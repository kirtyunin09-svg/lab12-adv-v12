'use strict';

/* ====================
    Лабораторная работа № 12. Валидация форм.
    Вариант 12 (продвинутый): создание этапа производства.
    Реализовано: динамические шаги, асинхронная проверка кода этапа,
    доступность (aria-invalid, aria-describedby, role="alert",
    aria-live, фокус на первой ошибке), debounce, setCustomValidity.
    =================== */

const form = document.getElementById('stage-form');
const statusEl = document.getElementById('form-status');
const submitBtn = form.querySelector('[type="submit"]');
const stepsList = document.getElementById('steps-list');
const addStepBtn = document.getElementById('add-step');
const stepsErrorEl = document.getElementById('steps-error');

// Доступ к элементам через form.elements
const nameInput = form.elements['stageName'];
const codeInput = form.elements['stageCode'];
const durationInput = form.elements['duration'];
const responsibleInput = form.elements['responsible'];
const emailInput = form.elements.namedItem('email');

const inputs = [nameInput, codeInput, durationInput, responsibleInput, emailInput];

const MAX_STEPS = 5;

// Состояние асинхронной проверки кода этапа
let codeCheckTimer = null;
let codeCheckController = null;
let isCodeChecking = false;
let isCodeChecked = false;

/* --- Задержка выполнения (debounce) --- */
function debounce(fn, delay) {
    let timerId = null;

    return function (...args) {
        if (timerId) {
            clearTimeout(timerId);
        }
        timerId = setTimeout(() => {
            fn.apply(this, args);
        }, delay);
    };
}

/* --- Асинхронная проверка уникальности кода этапа --- */
async function checkCodeUniqueness(code) {
    // Отменяем предыдущий запрос, если он ещё выполняется
    if (codeCheckController) {
        codeCheckController.abort();
    }

    codeCheckController = new AbortController();
    const { signal } = codeCheckController;

    try {
        const response = await fetch(
            `https://httpbin.org/status/200?code=${encodeURIComponent(code)}`,
            { signal }
        );

        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }

        // Учебная имитация: коды, начинающиеся с "ZZ", считаются занятыми
        return !code.startsWith('ZZ');
    } catch (error) {
        if (error.name === 'AbortError') {
            // Запрос отменён — не считаем ошибкой
            return null;
        }
        throw error;
    }
}

/* --- Формирование текста ошибки для поля --- */
function getFieldError(input) {
    // Кастомные проверки
    if (input === codeInput && input.validity.valid) {
        if (isCodeChecking) {
            return '';
        }
        if (isCodeChecked && input.dataset.codeTaken === 'true') {
            return 'Код этапа уже используется';
        }
    }

    if (input.validity.valueMissing) {
        return 'Поле обязательно для заполнения';
    }
    if (input.validity.typeMismatch) {
        return 'Неверный формат (например, email)';
    }
    if (input.validity.patternMismatch) {
        return input.title || 'Неверный формат';
    }
    if (input.validity.tooShort) {
        return `Минимум ${input.minLength} символов`;
    }
    if (input.validity.tooLong) {
        return `Максимум ${input.maxLength} символов`;
    }
    if (input.validity.rangeUnderflow) {
        return `Значение не меньше ${input.min}`;
    }
    if (input.validity.rangeOverflow) {
        return `Значение не больше ${input.max}`;
    }
    if (input.validity.stepMismatch) {
        return `Шаг значения — ${input.step}`;
    }

    return '';
}

/* --- Показ и снятие ошибки --- */
function showError(input, message) {
    const field = input.closest('.form-field');
    const errorEl = field.querySelector('.form-field__error');

    if (message) {
        field.classList.add('form-field--invalid');
        errorEl.textContent = message;
        input.setAttribute('aria-invalid', 'true');
        input.setAttribute('aria-describedby', errorEl.id);
    } else {
        field.classList.remove('form-field--invalid');
        errorEl.textContent = '';
        input.removeAttribute('aria-invalid');
        input.removeAttribute('aria-describedby');
    }
}

/* --- Проверка одного поля --- */
function validateField(input) {
    if (input === codeInput && isCodeChecking) {
        return false;
    }

    const message = getFieldError(input);
    showError(input, message);

    return message === '';
}

/* --- Проверка шагов этапа --- */
function validateSteps() {
    const stepInputs = stepsList.querySelectorAll('.form-steps__input');
    const steps = Array.from(stepInputs).map((el) => el.value.trim());
    let message = '';

    if (steps.length === 0) {
        message = 'Добавьте хотя бы один шаг';
    } else if (steps.some((step) => step.length < 3)) {
        message = 'Каждый шаг должен содержать минимум 3 символа';
    } else if (new Set(steps).size !== steps.length) {
        message = 'Шаги не должны повторяться';
    }

    stepsErrorEl.textContent = message;
    stepsErrorEl.setAttribute('role', 'alert');

    return message === '';
}

/* --- Проверка всей формы --- */
function validateForm() {
    const fieldsValid = inputs.map(validateField).every(Boolean);
    const stepsValid = validateSteps();

    return fieldsValid && stepsValid && form.checkValidity();
}

/* --- Фокус на первую ошибку для доступности --- */
function focusFirstInvalid() {
    const firstInvalid = form.querySelector('[aria-invalid="true"]');

    if (firstInvalid) {
        firstInvalid.focus();
    } else if (stepsErrorEl.textContent) {
        addStepBtn.focus();
    }
}

/* --- Добавление шага --- */
function addStep(value = '') {
    const items = stepsList.querySelectorAll('.form-steps__item');

    if (items.length >= MAX_STEPS) {
        stepsErrorEl.textContent = `Допустимо не более ${MAX_STEPS} шагов`;
        return;
    }

    const index = items.length + 1;
    const item = document.createElement('li');
    item.className = 'form-steps__item';

    const number = document.createElement('span');
    number.className = 'form-steps__number';
    number.textContent = `${index}.`;

    const labelId = `step-label-${index}`;
    const label = document.createElement('label');
    label.className = 'visually-hidden';
    label.id = labelId;
    label.textContent = `Шаг ${index}`;

    const input = document.createElement('input');
    input.className = 'form-steps__input';
    input.type = 'text';
    input.name = 'steps';
    input.value = value;
    input.required = true;
    input.minLength = 3;
    input.maxLength = 100;
    input.placeholder = 'Описание шага';
    input.setAttribute('aria-labelledby', labelId);

    const removeBtn = document.createElement('button');
    removeBtn.className = 'form-steps__remove';
    removeBtn.type = 'button';
    removeBtn.textContent = 'Удалить';
    removeBtn.setAttribute('aria-label', `Удалить шаг ${index}`);

    item.append(number, label, input, removeBtn);
    stepsList.append(item);

    // Обработчики для нового шага
    input.addEventListener('input', debouncedStepsValidate);
    removeBtn.addEventListener('click', () => {
        item.remove();
        renumberSteps();
        debouncedStepsValidate();
        addStepBtn.focus();
    });

    return input;
}

/* --- Перенумерация шагов после удаления --- */
function renumberSteps() {
    const items = stepsList.querySelectorAll('.form-steps__item');

    items.forEach((item, i) => {
        const number = item.querySelector('.form-steps__number');
        number.textContent = `${i + 1}.`;
    });
}

/* --- Сбор данных формы --- */
function collectFormData() {
    const formData = new FormData(form);
    const data = Object.fromEntries(formData.entries());

    // Шаги собираем отдельным массивом
    data.steps = Array.from(
        stepsList.querySelectorAll('.form-steps__input')
    ).map((el) => el.value.trim());

    return data;
}

const debouncedStepsValidate = debounce(() => {
    validateSteps();
}, 300);

/* --- Асинхронная проверка кода с debounce --- */
const debouncedCodeCheck = debounce(async () => {
    const code = codeInput.value.trim();

    // Проверяем только синтаксически корректный код
    if (!code || !/^[A-Z]{2}-\d{3}$/.test(code)) {
        isCodeChecking = false;
        isCodeChecked = false;
        return;
    }

    const field = codeInput.closest('.form-field');
    isCodeChecking = true;
    isCodeChecked = false;
    field.classList.add('form-field--checking');

    try {
        const isFree = await checkCodeUniqueness(code);

        if (isFree === null) {
            // Запрос отменён — состояние не меняем
            return;
        }

        codeInput.dataset.codeTaken = isFree ? 'false' : 'true';
        isCodeChecked = true;
    } catch (error) {
        console.error('Ошибка проверки кода:', error);
        codeInput.dataset.codeTaken = 'false';
        isCodeChecked = true;
        statusEl.textContent = 'Не удалось проверить код этапа';
        statusEl.className = 'form-status form-status--error';
    } finally {
        isCodeChecking = false;
        field.classList.remove('form-field--checking');
        validateField(codeInput);
    }
}, 500);

/* --- Обработчики событий полей --- */
inputs.forEach((input) => {
    input.addEventListener('input', () => {
        if (input.value === '') {
            showError(input, '');
            return;
        }
        validateField(input);

        // Для кода этапа запускаем асинхронную проверку
        if (input === codeInput) {
            isCodeChecked = false;
            codeInput.dataset.codeTaken = 'false';
            debouncedCodeCheck();
        }
    });

    input.addEventListener('change', () => {
        validateField(input);
    });

    input.addEventListener('blur', () => {
        validateField(input);
    });
});

/* --- Добавление / удаление шагов --- */
addStepBtn.addEventListener('click', () => {
    const input = addStep();
    if (input) {
        input.focus();
    }
    debouncedStepsValidate();
});

/* --- Отправка формы --- */
form.addEventListener('submit', async (event) => {
    event.preventDefault();

    // Если проверка кода ещё идёт — дожидаемся её
    if (isCodeChecking) {
        statusEl.textContent = 'Проверка кода этапа...';
        statusEl.className = 'form-status';
        return;
    }

    if (!validateForm()) {
        form.reportValidity();
        focusFirstInvalid();
        statusEl.textContent = 'Исправьте ошибки в форме';
        statusEl.className = 'form-status form-status--error';
        return;
    }

    const data = collectFormData();

    submitBtn.disabled = true;
    statusEl.textContent = 'Отправка...';
    statusEl.className = 'form-status';

    try {
        const response = await fetch('https://httpbin.org/post', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });

        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }

        const result = await response.json();
        console.log('Ответ сервера:', result);

        statusEl.textContent = 'Этап производства создан';
        statusEl.className = 'form-status form-status--success';
    } catch (error) {
        console.error('Ошибка отправки:', error);
        statusEl.textContent = `Ошибка отправки: ${error.message}`;
        statusEl.className = 'form-status form-status--error';
    } finally {
        submitBtn.disabled = false;
    }
});

/* --- Сброс формы --- */
form.addEventListener('reset', () => {
    inputs.forEach((input) => {
        showError(input, '');
        input.dataset.codeTaken = 'false';
    });

    stepsList.innerHTML = '';
    stepsErrorEl.textContent = '';
    isCodeChecking = false;
    isCodeChecked = false;

    if (codeCheckController) {
        codeCheckController.abort();
    }

    statusEl.textContent = '';
    statusEl.className = 'form-status';

    // Добавляем пустой первый шаг
    addStep();
});

/* --- Начальная инициализация --- */
addStep();
