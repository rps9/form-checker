import smtplib
import os
import re
import sys
from dataclasses import dataclass, field
from datetime import datetime
from html.parser import HTMLParser
from typing import Optional
from urllib.parse import urljoin
from zoneinfo import ZoneInfo
import requests
from dotenv import load_dotenv


ENTRY_NAME_RE = re.compile(r"^entry\.\d+$")
FORM_RESPONSE_RE = re.compile(r"/formResponse(?:[?#].*)?$")
CANARY_EMAIL = "form-checker@example.com"


@dataclass
class WebsiteField:
    name: str
    kind: str = "text"
    choices: list[str] = field(default_factory=list)
    required: bool = False


@dataclass
class WebsiteForm:
    action_url: Optional[str]
    fields: dict[str, WebsiteField]
    iframe_urls: list[str] = field(default_factory=list)
    embedded_codes: list[str] = field(default_factory=list)


class WebsiteFormParser(HTMLParser):
    def __init__(self, base_url):
        super().__init__(convert_charrefs=True)
        self.base_url = base_url
        self.form_action_url = None
        self.fields = {}
        self.iframe_urls = []
        self.embedded_codes = []
        self._current_select_name = None
        self._current_option = None

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        embedded_code = attrs.get("data-code")
        if embedded_code and "entry." in embedded_code:
            self.embedded_codes.append(embedded_code)

        if tag == "form":
            action = attrs.get("action")
            if action and "/formResponse" in action:
                self.form_action_url = urljoin(self.base_url, action)
            return

        if tag == "iframe":
            src = attrs.get("src")
            if src:
                self.iframe_urls.append(urljoin(self.base_url, src))
            return

        if tag == "input":
            self._add_input(attrs)
            return

        if tag == "textarea":
            self._add_field(attrs.get("name"), "textarea", required="required" in attrs)
            return

        if tag == "select":
            name = attrs.get("name")
            if ENTRY_NAME_RE.match(name or ""):
                self._current_select_name = name
                self._add_field(name, "select", required="required" in attrs)
            return

        if tag == "option" and self._current_select_name:
            self._current_option = {
                "value": attrs.get("value"),
                "text": "",
            }

    def handle_data(self, data):
        if self._current_option is not None:
            self._current_option["text"] += data

    def handle_endtag(self, tag):
        if tag == "option" and self._current_select_name and self._current_option is not None:
            value = self._current_option["value"]
            if value is None:
                value = self._current_option["text"].strip()
            if value:
                self._add_choice(self._current_select_name, value)
            self._current_option = None
            return

        if tag == "select":
            self._current_select_name = None
            self._current_option = None

    def _add_input(self, attrs):
        name = attrs.get("name")
        if not ENTRY_NAME_RE.match(name or ""):
            return

        input_type = (attrs.get("type") or "text").lower()
        if input_type in {"button", "file", "hidden", "image", "reset", "submit"}:
            return

        self._add_field(name, input_type, required="required" in attrs)

        if input_type in {"radio", "checkbox"}:
            self._add_choice(name, attrs.get("value") or "on")

    def _add_field(self, name, kind, required=False):
        if not ENTRY_NAME_RE.match(name or ""):
            return

        current = self.fields.get(name)
        if current:
            current.required = current.required or required
            if current.kind not in {"radio", "checkbox", "select"}:
                current.kind = kind
            return

        self.fields[name] = WebsiteField(name=name, kind=kind, required=required)

    def _add_choice(self, name, value):
        field_info = self.fields.get(name)
        if not field_info:
            return
        if value not in field_info.choices:
            field_info.choices.append(value)


def send_message(message, sender_email, sender_password, recipient_emails):
    recipient_list = [email.strip() for email in recipient_emails.split(",") if email.strip()]

    server = smtplib.SMTP("smtp.gmail.com", 587)
    server.starttls()
    server.login(sender_email, sender_password)

    for recipient_email in recipient_list:
        server.sendmail(sender_email, recipient_email, message)

    server.quit()


def _required_env(name):
    value = os.getenv(name)
    if not value:
        raise RuntimeError(f"Missing required environment variable: {name}")
    return value


def _today_strings():
    now_et = datetime.now(ZoneInfo("America/New_York"))
    return now_et.strftime("%Y-%m-%d"), now_et.strftime("%Y%m%d")


def _build_email_with_date(base_email, date_compact):
    if "@" not in base_email:
        return f"{base_email}.{date_compact}"
    local, domain = base_email.split("@", 1)
    return f"{local}+{date_compact}@{domain}"


def _build_payload_from_fields(fields, base_email):
    date_display, date_compact = _today_strings()
    email_value = _build_email_with_date(base_email, date_compact)
    payload = {}

    for name, field_info in fields.items():
        payload[name] = _value_for_field(field_info, email_value, date_display)

    return payload


def _value_for_field(field_info, email_value, date_display):
    if field_info.choices:
        return field_info.choices[0]
    if field_info.kind == "date":
        return date_display
    if field_info.kind == "email":
        return email_value
    if field_info.kind == "tel":
        return "555-010-0000"
    return f"CANARY Form Checker {date_display}"


def _fetch_website_form(website_url):
    visited_urls = set()
    pending_urls = [website_url]
    last_error = None

    while pending_urls:
        url = pending_urls.pop(0)
        if url in visited_urls:
            continue
        visited_urls.add(url)

        try:
            response = requests.get(url, timeout=20)
            response.raise_for_status()
        except requests.RequestException as exc:
            last_error = exc
            continue

        parsed_form = _parse_website_form_html(response.text, response.url)
        if parsed_form.fields:
            return parsed_form

        for iframe_url in parsed_form.iframe_urls:
            if iframe_url not in visited_urls:
                pending_urls.append(iframe_url)

        for embed_url in _find_google_embed_urls(response.text):
            if embed_url not in visited_urls:
                pending_urls.append(embed_url)

    message = f"No entry.* fields found at {website_url}"
    if last_error:
        message = f"{message}; last fetch error: {last_error}"
    raise ValueError(message)


def _parse_website_form_html(html, base_url):
    parser = WebsiteFormParser(base_url)
    parser.feed(html)
    parsed_form = WebsiteForm(
        action_url=parser.form_action_url,
        fields=parser.fields,
        iframe_urls=parser.iframe_urls,
        embedded_codes=parser.embedded_codes,
    )

    for embedded_code in parser.embedded_codes:
        embedded_form = _parse_website_form_html(embedded_code, base_url)
        if embedded_form.action_url and not parsed_form.action_url:
            parsed_form.action_url = embedded_form.action_url
        parsed_form.fields.update(embedded_form.fields)

    return parsed_form


def _find_google_embed_urls(html):
    urls = set()
    for match in re.findall(r"https://[^\"'<>\\\s]+googleusercontent\.com/embeds/[^\"'<>\\\s]+", html):
        urls.add(match.replace("\\u003d", "=").replace("\\u0026", "&"))
    return sorted(urls)


def _view_url_from_action(action_url):
    if not action_url:
        return None
    if "/formResponse" not in action_url:
        return None
    return FORM_RESPONSE_RE.sub("/viewform", action_url)


def _fetch_form_entry_ids(form_view_url):
    response = requests.get(form_view_url, timeout=20)
    response.raise_for_status()
    html = response.text
    entry_ids = set(re.findall(r'data-params="[^"]*?\[\[(\d+),', html))
    if entry_ids:
        return {f"entry.{entry_id}" for entry_id in entry_ids}
    return set(re.findall(r'name="(entry\.\d+)"', html))


def _compare_payload_to_form(payload, form_view_url):
    form_entries = _fetch_form_entry_ids(form_view_url)
    payload_entries = set(payload.keys())
    missing_in_form = sorted(payload_entries - form_entries)
    missing_in_payload = sorted(form_entries - payload_entries)
    return missing_in_form, missing_in_payload


def check_form_entries(form_view_url, payload):
    try:
        missing_in_form, missing_in_payload = _compare_payload_to_form(payload, form_view_url)
    except requests.RequestException as exc:
        return False, f"Form entry check failed: {exc}"
    if missing_in_form or missing_in_payload:
        details = []
        if missing_in_form:
            details.append(f"Entries in payload not in form: {', '.join(missing_in_form)}")
        if missing_in_payload:
            details.append(f"Entries in form not in payload: {', '.join(missing_in_payload)}")
        return False, "Form entry mismatch detected. " + " | ".join(details)
    return True, "Form entry check passed."


def submit_form(form_action_url, payload):
    response = requests.post(form_action_url, data=payload, timeout=20)
    if response.status_code == 200:
        success_text = (
            "Your response has been received. When an appointment becomes available, "
            "you will receive a call from our office. Thank you!"
        )
        if success_text in response.text:
            return True, "Form submitted successfully."
        return False, "Form submission failed: confirmation text not found."
    return False, f"Form submission failed: HTTP {response.status_code}"


def main():
    load_dotenv()

    try:
        sender_email = _required_env("SENDER_EMAIL")
        sender_password = _required_env("EMAIL_PASSWORD")
        failed_recipient_emails = _required_env("RECIPIENT_EMAILS_FAILED")
        website_url = _required_env("WEBSITE_URL")
    except RuntimeError as exc:
        print(str(exc))
        sys.exit(1)

    form_action_url = None
    form_view_url = None

    try:
        website_form = _fetch_website_form(website_url)
        payload = _build_payload_from_fields(website_form.fields, CANARY_EMAIL)
        if website_form.action_url:
            form_action_url = website_form.action_url
            form_view_url = _view_url_from_action(website_form.action_url)
    except (ValueError, requests.RequestException) as exc:
        payload = {}
        check_success = False
        check_message = f"Website field check failed: {exc}"
    else:
        if form_view_url:
            check_success, check_message = check_form_entries(form_view_url, payload)
        else:
            check_success = True
            check_message = f"Website field check passed. Found {len(payload)} fields."

    if not form_action_url:
        submit_success = False
        submit_message = "Form submission failed: no form action URL found."
    elif not payload:
        submit_success = False
        submit_message = "Form submission skipped: no website fields found."
    else:
        submit_success, submit_message = submit_form(form_action_url, payload)
    success = check_success and submit_success
    message = f"{check_message}\n{submit_message}"
    print(message)

    if not success:
        subject = "Daily Form Submission Failed"
        send_message(f"Subject: {subject}\n\n{message}", sender_email, sender_password, failed_recipient_emails)
        sys.exit(1)


if __name__ == "__main__":
    main()
