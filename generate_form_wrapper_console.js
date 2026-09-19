(function generateFormWrapperFromGoogleForm() {
  assertRespondentFormPage();

  const TYPE = {
    SHORT_TEXT: 0,
    PARAGRAPH_TEXT: 1,
    MULTIPLE_CHOICE: 2,
    DROPDOWN: 3,
    CHECKBOXES: 4,
    DATE: 9,
  };

  const STYLE = `<link href="https://fonts.googleapis.com/css2?family=Montserrat&display=swap" rel="stylesheet">
<style>
    html,
    body {
        margin: 0;
        padding: 0;
        width: 100%;
        overflow-x: hidden;
    }
    *,
    *::before,
    *::after {
        box-sizing: border-box;
    }
    #form {
        font-family: 'Montserrat', sans-serif !important;
        margin: auto;
        max-width: 100%;
        padding: 10px 14px 20px;
    }
    input[type="radio"],
    input[type="checkbox"] {
        accent-color: rgb(19, 79, 92);
    }
    .radio-label,
    .checkbox-label {
        font-size: 14px;
    }
    .form-element {
        margin-bottom: 15px;
    }
    .field-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        margin-bottom: 5px;
    }
    .field-header label,
    .field-header .field-label {
        margin-bottom: 0;
    }
    .required-pill {
        flex: 0 0 auto;
        border: 1px solid rgba(19, 79, 92, 0.24);
        border-radius: 999px;
        color: rgb(19, 79, 92);
        font-size: 12px;
        font-weight: 600;
        line-height: 1;
        padding: 5px 8px;
    }
    label {
        display: block;
        margin-bottom: 5px;
    }
    input[type="text"],
    input[type="email"],
    input[type="tel"],
    input[type="date"],
    select,
    textarea,
    button {
        padding: 8px;
        width: 100%;
        box-sizing: border-box;
        font-family: inherit;
    }
    textarea {
        resize: vertical;
    }
    button {
        padding: 10px 20px;
        background-color: rgb(19, 79, 92);
        color: white;
        border: none;
        cursor: pointer;
        transition: background-color 0.3s linear;
    }
    button:hover {
        background-color: rgb(10, 50, 59);
    }
    .submit-element {
        margin-top: 20px;
        padding-bottom: 24px;
    }
    .submit-element button {
        min-height: 44px;
    }
    .form-alert,
    .field-error {
        display: block;
        color: #b00020;
        font-size: 13px;
        line-height: 1.35;
    }
    .form-alert {
        background: #fff4f4;
        border: 1px solid rgba(176, 0, 32, 0.28);
        border-radius: 6px;
        margin-bottom: 15px;
        padding: 10px 12px;
    }
    .form-alert[hidden] {
        display: none;
    }
    .field-error {
        min-height: 18px;
        margin-top: 5px;
    }
    .form-element.invalid {
        background: #fff8f8;
        border-left: 3px solid #b00020;
        padding-left: 10px;
    }
    .form-element.invalid input[type="text"],
    .form-element.invalid input[type="email"],
    .form-element.invalid input[type="tel"],
    .form-element.invalid input[type="date"],
    .form-element.invalid select,
    .form-element.invalid textarea {
        border: 2px solid #b00020;
        outline: none;
    }
    .form-element.invalid .field-header label,
    .form-element.invalid .field-header .field-label {
        color: #b00020;
    }
    #response-message {
        margin-top: 20px;
        color: green;
        font-weight: bold;
    }
    @media (max-width: 600px) {
        input[type="text"],
        input[type="email"],
        input[type="tel"],
        input[type="date"],
        select,
        textarea,
        button {
            font-size: 16px;
        }
        .field-header {
            align-items: flex-start;
            flex-direction: column;
            gap: 6px;
        }
        .required-pill {
            font-size: 11px;
        }
        #form {
            padding: 10px 12px 20px;
        }
    }
</style>`;

  const VALIDATION_SCRIPT = `<script>
(function() {
  const form = document.getElementById("form");
  const errorSummary = document.getElementById("form-error-summary");

  if (!form) {
    return;
  }

  form.setAttribute("novalidate", "novalidate");

  form.addEventListener("submit", function(event) {
    clearValidation();
    const firstInvalid = validateForm();

    if (!firstInvalid) {
      return;
    }

    event.preventDefault();

    if (errorSummary) {
      errorSummary.textContent = "Please fill out the highlighted required fields before submitting.";
      errorSummary.hidden = false;
    }

    firstInvalid.scrollIntoView({ behavior: "smooth", block: "center" });
    focusFirstControl(firstInvalid);
  });

  form.addEventListener("input", revalidateChangedField);
  form.addEventListener("change", revalidateChangedField);
  form.addEventListener("focusout", function(event) {
    const field = event.target.closest(".form-element[data-required='true']");
    if (field && !isFieldFilled(field)) {
      validateElement(field);
    }
  });

  function revalidateChangedField(event) {
    const field = event.target.closest(".form-element[data-required='true']");
    if (field && field.classList.contains("invalid")) {
      validateElement(field);
    }
  }

  function validateForm() {
    const fields = Array.from(form.querySelectorAll(".form-element[data-required='true']"));
    let firstInvalid = null;

    fields.forEach(function(field) {
      if (!validateElement(field) && !firstInvalid) {
        firstInvalid = field;
      }
    });

    return firstInvalid;
  }

  function validateElement(field) {
    const isValid = isFieldFilled(field);
    const error = field.querySelector(".field-error");
    const controls = field.querySelectorAll("input, textarea, select");

    field.classList.toggle("invalid", !isValid);
    controls.forEach(function(control) {
      control.setAttribute("aria-invalid", String(!isValid));
    });

    if (error) {
      error.textContent = isValid ? "" : "This field is required.";
    }

    if (errorSummary && isValid && !form.querySelector(".form-element.invalid")) {
      errorSummary.hidden = true;
      errorSummary.textContent = "";
    }

    return isValid;
  }

  function isFieldFilled(field) {
    const choices = Array.from(field.querySelectorAll("input[type='radio'], input[type='checkbox']"));
    if (choices.length) {
      return choices.some(function(choice) {
        return choice.checked;
      });
    }

    const control = field.querySelector("input, textarea, select");
    return Boolean(control && String(control.value || "").trim());
  }

  function focusFirstControl(field) {
    const control = field.querySelector("input, textarea, select");
    if (control && typeof control.focus === "function") {
      control.focus({ preventScroll: true });
    }
  }

  function clearValidation() {
    if (errorSummary) {
      errorSummary.hidden = true;
      errorSummary.textContent = "";
    }

    form.querySelectorAll(".form-element.invalid").forEach(function(field) {
      field.classList.remove("invalid");
    });

    form.querySelectorAll(".field-error").forEach(function(error) {
      error.textContent = "";
    });

    form.querySelectorAll("[aria-invalid='true']").forEach(function(control) {
      control.setAttribute("aria-invalid", "false");
    });
  }
})();
</script>`;

  const fields = getFields();
  const actionUrl = getActionUrl();

  if (!fields.length) {
    throw new Error("No supported Google Form fields found on this page.");
  }

  const html = [
    STYLE,
    "",
    `<form id="form" action="${escapeAttribute(actionUrl)}" method="POST" target="_self" novalidate>`,
    "  <div id=\"form-error-summary\" class=\"form-alert\" role=\"alert\" hidden></div>",
    "",
    ...fields.map(renderField),
    "  <div class=\"form-element submit-element\">",
    "    <button type=\"submit\">Submit</button>",
    "  </div>",
    "",
    "</form>",
    "",
    VALIDATION_SCRIPT,
  ].join("\n");

  copyToClipboard(html)
    .then(function() {
      console.log("Copied generated form_wrapper.html to clipboard.");
      console.log(html);
    })
    .catch(function(error) {
      console.warn("Generated HTML, but clipboard copy failed:", error);
      console.log(html);
      window.generatedFormWrapperHtml = html;
      console.info("The HTML is also available at window.generatedFormWrapperHtml.");
    });

  return html;

  function getFields() {
    const fieldsFromData = getFieldsFromPublicLoadData();
    if (fieldsFromData.length) {
      return fieldsFromData;
    }

    throw new Error("Could not find Google Forms metadata. Open the published /viewform page and run this script after the form finishes loading.");
  }

  function assertRespondentFormPage() {
    const url = new URL(window.location.href);
    const isGoogleFormsPage = url.hostname === "docs.google.com" && url.pathname.startsWith("/forms/");
    const isEditorPage = /\/edit\/?$/.test(url.pathname);
    const isViewFormPage = /\/viewform\/?$/.test(url.pathname);

    if (!isGoogleFormsPage) {
      throw new Error("Run this on the live Google Form page, not on a local HTML file or generated wrapper.");
    }

    if (isEditorPage) {
      throw new Error("This is the Google Forms editor page. Click Preview or open the published /viewform URL, then run the script there.");
    }

    if (!isViewFormPage) {
      throw new Error("Run this on the published Google Form /viewform page.");
    }
  }

  function getFieldsFromPublicLoadData() {
    const loadData = window.FB_PUBLIC_LOAD_DATA_;
    const fieldsByName = new Map();
    const domRequiredByName = getDomRequiredByName();

    walk(loadData, function(node) {
      if (!Array.isArray(node)) {
        return;
      }

      const label = node[1];
      const type = node[3];
      const entries = node[4];

      if (typeof label !== "string" || typeof type !== "number" || !Array.isArray(entries)) {
        return;
      }

      entries.forEach(function(entry) {
        if (!Array.isArray(entry) || !/^\d+$/.test(String(entry[0]))) {
          return;
        }

        const name = "entry." + entry[0];
        if (fieldsByName.has(name)) {
          return;
        }

        const choices = extractChoices(entry[1]);
        const field = {
          label: cleanText(label),
          name: name,
          id: uniqueId(cleanText(label), fieldsByName.size),
          type: inputTypeForQuestion(type, label, choices),
          required: Boolean(entry[2]) || Boolean(entry[3]) || Boolean(domRequiredByName.get(name)),
          choices: choices,
        };

        if (isSupportedField(field)) {
          fieldsByName.set(name, field);
        }
      });
    });

    return Array.from(fieldsByName.values());
  }

  function getDomRequiredByName() {
    const requiredByName = new Map();
    const questionElements = Array.from(document.querySelectorAll("div[role='listitem']"));

    questionElements.forEach(function(questionElement) {
      const namedControl = questionElement.querySelector("input[name^='entry.'], textarea[name^='entry.'], select[name^='entry.']");
      if (!namedControl) {
        return;
      }

      requiredByName.set(namedControl.name, isDomRequired(questionElement, namedControl));
    });

    return requiredByName;
  }

  function getFieldsFromDom() {
    const fields = [];
    const seenNames = new Set();
    const questionElements = Array.from(document.querySelectorAll("div[role='listitem']"));

    questionElements.forEach(function(questionElement, index) {
      const namedControl = questionElement.querySelector("input[name^='entry.'], textarea[name^='entry.'], select[name^='entry.']");
      if (!namedControl || seenNames.has(namedControl.name)) {
        return;
      }

      const label = findQuestionLabel(questionElement) || namedControl.getAttribute("aria-label") || "Question " + (index + 1);
      const choices = extractDomChoices(questionElement);
      const field = {
        label: cleanText(label),
        name: namedControl.name,
        id: uniqueId(cleanText(label), fields.length),
        type: inputTypeForDomQuestion(questionElement, namedControl, label, choices),
        required: isDomRequired(questionElement, namedControl),
        choices: choices,
      };

      if (isSupportedField(field)) {
        seenNames.add(field.name);
        fields.push(field);
      }
    });

    return fields;
  }

  function getActionUrl() {
    const formElement = document.querySelector("form[action*='/formResponse']");
    if (formElement && formElement.action) {
      return formElement.action;
    }

    const url = new URL(window.location.href);
    url.search = "";
    url.hash = "";
    return url.toString().replace(/\/viewform\/?$/, "/formResponse");
  }

  function renderField(field) {
    if (field.type === "radio" || field.type === "checkbox") {
      return renderChoiceField(field);
    }

    if (field.type === "textarea") {
      return [
        `  <div class="form-element"${requiredDataAttribute(field)}>`,
        renderFieldHeader(field, true),
        `    <textarea name="${escapeAttribute(field.name)}" id="${escapeAttribute(field.id)}" rows="3"${requiredAttribute(field)}${errorAttribute(field)}></textarea>`,
        renderFieldError(field),
        "  </div>",
        "",
      ].join("\n");
    }

    if (field.type === "select") {
      return [
        `  <div class="form-element"${requiredDataAttribute(field)}>`,
        renderFieldHeader(field, true),
        `    <select name="${escapeAttribute(field.name)}" id="${escapeAttribute(field.id)}"${requiredAttribute(field)}${errorAttribute(field)}>`,
        "      <option value=\"\"></option>",
        ...field.choices.map(function(choice) {
          return `      <option value="${escapeAttribute(choice)}">${escapeHtml(choice)}</option>`;
        }),
        "    </select>",
        renderFieldError(field),
        "  </div>",
        "",
      ].join("\n");
    }

    return [
      `  <div class="form-element"${requiredDataAttribute(field)}>`,
      renderFieldHeader(field, true),
      `    <input type="${escapeAttribute(field.type)}" name="${escapeAttribute(field.name)}" id="${escapeAttribute(field.id)}"${requiredAttribute(field)}${errorAttribute(field)}>`,
      renderFieldError(field),
      "  </div>",
      "",
    ].join("\n");
  }

  function renderChoiceField(field) {
    const className = field.type === "checkbox" ? "checkbox-label" : "radio-label";
    return [
      `  <div class="form-element"${requiredDataAttribute(field)}>`,
      renderFieldHeader(field, false),
      ...field.choices.map(function(choice, index) {
        const required = field.type === "radio" && field.required && index === 0 ? " required" : "";
        return `    <label class="${className}"><input type="${field.type}" name="${escapeAttribute(field.name)}" value="${escapeAttribute(choice)}"${required}${errorAttribute(field)}> ${escapeHtml(choice)}</label>`;
      }),
      renderFieldError(field),
      "  </div>",
      "",
    ].join("\n");
  }

  function renderFieldHeader(field, hasForAttribute) {
    const labelAttribute = hasForAttribute ? ` for="${escapeAttribute(field.id)}"` : "";
    return [
      "    <div class=\"field-header\">",
      `      <label${labelAttribute}>${escapeHtml(field.label)}</label>`,
      field.required ? "      <span class=\"required-pill\">Required</span>" : "",
      "    </div>",
    ].filter(Boolean).join("\n");
  }

  function renderFieldError(field) {
    if (!field.required) {
      return "";
    }

    return `    <div class="field-error" id="${escapeAttribute(errorId(field))}" aria-live="polite"></div>`;
  }

  function errorAttribute(field) {
    return field.required ? ` aria-describedby="${escapeAttribute(errorId(field))}"` : "";
  }

  function errorId(field) {
    return field.id + "-error";
  }

  function requiredDataAttribute(field) {
    return field.required ? " data-required=\"true\"" : "";
  }

  function inputTypeForQuestion(type, label, choices) {
    if (type === TYPE.PARAGRAPH_TEXT) {
      return "textarea";
    }
    if (type === TYPE.MULTIPLE_CHOICE) {
      return "radio";
    }
    if (type === TYPE.DROPDOWN) {
      return "select";
    }
    if (type === TYPE.CHECKBOXES) {
      return "checkbox";
    }
    if (type === TYPE.DATE) {
      return "date";
    }
    if (choices.length) {
      return "radio";
    }
    return inputTypeForLabel(label);
  }

  function inputTypeForDomQuestion(questionElement, control, label, choices) {
    if (control.tagName === "TEXTAREA") {
      return "textarea";
    }
    if (control.tagName === "SELECT") {
      return "select";
    }
    if (questionElement.querySelector("[role='checkbox']")) {
      return "checkbox";
    }
    if (questionElement.querySelector("[role='radio']") || choices.length) {
      return "radio";
    }
    if (control.type === "date") {
      return "date";
    }
    return inputTypeForLabel(label);
  }

  function inputTypeForLabel(label) {
    const normalizedLabel = String(label || "").toLowerCase();
    if (normalizedLabel.includes("email")) {
      return "email";
    }
    if (normalizedLabel.includes("phone")) {
      return "tel";
    }
    if (normalizedLabel.includes("date of birth") || normalizedLabel === "dob" || normalizedLabel.includes("birth date")) {
      return "date";
    }
    return "text";
  }

  function extractChoices(value) {
    if (!Array.isArray(value)) {
      return [];
    }

    return value
      .map(function(choice) {
        return Array.isArray(choice) ? choice[0] : choice;
      })
      .filter(function(choice) {
        return typeof choice === "string" && choice.trim() && choice !== "__other_option__";
      })
      .map(cleanText);
  }

  function extractDomChoices(questionElement) {
    return Array.from(questionElement.querySelectorAll("[role='radio'], [role='checkbox'], [role='option']"))
      .map(function(option) {
        return option.getAttribute("data-value") || option.getAttribute("aria-label") || option.textContent;
      })
      .map(cleanText)
      .filter(function(choice) {
        return choice && choice !== "__other_option__" && !/^other:?$/i.test(choice);
      });
  }

  function findQuestionLabel(questionElement) {
    const heading = questionElement.querySelector("[role='heading']");
    if (heading && cleanText(heading.textContent)) {
      return heading.textContent;
    }

    const labelledElement = questionElement.querySelector("[aria-labelledby]");
    if (labelledElement) {
      const ids = labelledElement.getAttribute("aria-labelledby").split(/\s+/);
      const text = ids
        .map(function(id) {
          const element = document.getElementById(id);
          return element ? element.textContent : "";
        })
        .join(" ");
      if (cleanText(text)) {
        return text;
      }
    }

    return "";
  }

  function isDomRequired(questionElement, control) {
    if (control.required || control.getAttribute("aria-required") === "true") {
      return true;
    }

    return Boolean(questionElement.querySelector("[aria-label*='Required'], [data-required='true']"));
  }

  function isSupportedField(field) {
    return field.label && field.name && (
      field.type === "text" ||
      field.type === "email" ||
      field.type === "tel" ||
      field.type === "date" ||
      field.type === "textarea" ||
      field.type === "radio" && field.choices.length ||
      field.type === "select" && field.choices.length ||
      field.type === "checkbox" && field.choices.length
    );
  }

  function walk(node, visitor) {
    visitor(node);
    if (!Array.isArray(node)) {
      return;
    }
    node.forEach(function(child) {
      walk(child, visitor);
    });
  }

  function uniqueId(label, index) {
    const slug = String(label || "")
      .toLowerCase()
      .replace(/&/g, " and ")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");

    return slug || "field-" + (index + 1);
  }

  function cleanText(value) {
    return String(value || "").replace(/\s+/g, " ").trim();
  }

  function requiredAttribute(field) {
    return field.required ? " required" : "";
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  function escapeAttribute(value) {
    return escapeHtml(value).replace(/"/g, "&quot;");
  }

  function copyToClipboard(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).catch(function() {
        return legacyCopyToClipboard(text);
      });
    }

    return legacyCopyToClipboard(text);
  }

  function legacyCopyToClipboard(text) {
    return new Promise(function(resolve, reject) {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.setAttribute("readonly", "");
      textarea.style.position = "fixed";
      textarea.style.top = "-9999px";
      textarea.style.left = "-9999px";
      document.body.appendChild(textarea);
      textarea.select();

      try {
        const copied = document.execCommand("copy");
        document.body.removeChild(textarea);
        copied ? resolve() : reject(new Error("document.execCommand('copy') returned false."));
      } catch (error) {
        document.body.removeChild(textarea);
        reject(error);
      }
    });
  }
})();
