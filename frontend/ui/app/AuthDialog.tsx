'use client';

import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Modal } from '@meridiani/components';
import { ApiError } from '@/api/api';
import type { LoginData, RegistrationData } from '@/api/types';
import { gameText } from './gameText';
import styles from './AuthDialog.module.css';

const text = gameText.auth;

// Enaka pravila kot v backendu, da učenec napako vidi takoj
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_PATTERN = /^[\p{L}\p{N}_.-]{3,50}$/u;
const NAME_PATTERN = /^\p{L}[\p{L}\p{M}' -]{0,99}$/u;
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 128;
const MIN_SCHOOL_LENGTH = 2;
const MAX_SCHOOL_LENGTH = 150;
const GRADES = ['1', '2', '3', '4'];
const CLASS_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

type Mode = 'login' | 'register';
type Field =
  | 'firstName'
  | 'lastName'
  | 'email'
  | 'username'
  | 'password'
  | 'passwordConfirm'
  | 'school'
  | 'grade'
  | 'classLetter';
type Values = Record<Field, string>;
type FieldErrors = Partial<Record<Field, string>>;

const EMPTY_VALUES: Values = {
  firstName: '',
  lastName: '',
  email: '',
  username: '',
  password: '',
  passwordConfirm: '',
  school: '',
  grade: '',
  classLetter: '',
};

const normalizeSchool = (school: string) => school.trim().replace(/\s+/g, ' ');

const validate = (mode: Mode, values: Values) => {
  const errors: FieldErrors = {};
  if (!EMAIL_PATTERN.test(values.email.trim())) {
    errors.email = text.errors.email;
  }
  if (mode === 'login') {
    if (!values.password) errors.password = text.errors.passwordRequired;
    return errors;
  }
  if (!NAME_PATTERN.test(values.firstName.trim())) {
    errors.firstName = text.errors.firstName;
  }
  if (!NAME_PATTERN.test(values.lastName.trim())) {
    errors.lastName = text.errors.lastName;
  }
  if (!USERNAME_PATTERN.test(values.username.trim())) {
    errors.username = text.errors.username;
  }
  if (values.password.length < MIN_PASSWORD_LENGTH || values.password.length > MAX_PASSWORD_LENGTH) {
    errors.password = text.errors.passwordLength;
  }
  if (values.passwordConfirm !== values.password) {
    errors.passwordConfirm = text.errors.passwordConfirm;
  }

  // Šola, letnik in oddelek so neobvezni, a vpisani vsi trije ali noben
  const school = normalizeSchool(values.school);
  if (school || values.grade || values.classLetter) {
    if (school.length < MIN_SCHOOL_LENGTH || school.length > MAX_SCHOOL_LENGTH) {
      errors.school = text.errors.school;
    }
    if (!values.grade) errors.grade = text.errors.grade;
    if (!values.classLetter) errors.classLetter = text.errors.classLetter;
  }
  return errors;
};

const toRegistration = (values: Values): RegistrationData => {
  const school = normalizeSchool(values.school);
  return {
    email: values.email,
    username: values.username,
    password: values.password,
    firstName: values.firstName.trim(),
    lastName: values.lastName.trim(),
    ...(school && { school, grade: Number(values.grade), classLetter: values.classLetter }),
  };
};

type AuthDialogProps = {
  onClose: () => void;
  onLogin: (data: LoginData) => Promise<void>;
  onRegister: (data: RegistrationData) => Promise<void>;
};

function AuthDialog({ onClose, onLogin, onRegister }: AuthDialogProps) {
  const [mode, setMode] = useState<Mode>('login');
  const [values, setValues] = useState<Values>(EMPTY_VALUES);
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const firstFieldRef = useRef<HTMLInputElement>(null);
  const id = useId();
  const content = text[mode];
  const titleId = `${id}-title`;

  useEffect(() => {
    firstFieldRef.current?.focus();
  }, [mode]);

  const switchMode = () => {
    setMode(mode === 'login' ? 'register' : 'login');
    setValues(EMPTY_VALUES);
    setIsPasswordVisible(false);
    setFieldErrors({});
    setFormError(null);
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;

    const errors = validate(mode, values);
    setFieldErrors(errors);
    setFormError(null);
    if (Object.keys(errors).length > 0) return;

    setIsSubmitting(true);
    try {
      if (mode === 'login') {
        await onLogin({ email: values.email, password: values.password });
      } else {
        await onRegister(toRegistration(values));
      }
      onClose();
    } catch (error) {
      setFormError(error instanceof ApiError ? error.message : text.errors.unavailable);
      setIsSubmitting(false);
    }
  };

  const closeOnEscape = (event: KeyboardEvent) => {
    if (event.key === 'Escape') onClose();
  };

  const fieldProps = (field: Field) => ({
    id: `${id}-${field}`,
    className: styles.input,
    value: values[field],
    onChange: (event: { target: { value: string } }) =>
      setValues((current) => ({ ...current, [field]: event.target.value })),
    'aria-invalid': fieldErrors[field] !== undefined,
    'aria-describedby': fieldErrors[field] ? `${id}-${field}-error` : undefined,
  });

  const fieldError = (field: Field) =>
    fieldErrors[field] && (
      <p id={`${id}-${field}-error`} className={styles.fieldError}>
        {fieldErrors[field]}
      </p>
    );

  const passwordType = isPasswordVisible ? 'text' : 'password';

  return (
    <Modal isOpen className={styles.dialog}>
      <div role="dialog" aria-modal="true" aria-labelledby={titleId} onKeyDown={closeOnEscape}>
        <button type="button" className={styles.close} aria-label={text.closeLabel} onClick={onClose}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>

        <p className={styles.eyebrow}>{text.eyebrow}</p>
        <h1 id={titleId} className={styles.title}>
          {content.title}
        </h1>
        <p className={styles.description}>{content.description}</p>

        <form className={styles.form} noValidate onSubmit={(event) => void submit(event)}>
          {mode === 'register' && (
            <div className={styles.row}>
              <div className={styles.field}>
                <label htmlFor={`${id}-firstName`}>{text.firstNameLabel}</label>
                <input {...fieldProps('firstName')} ref={firstFieldRef} type="text" autoComplete="given-name" />
                {fieldError('firstName')}
              </div>
              <div className={styles.field}>
                <label htmlFor={`${id}-lastName`}>{text.lastNameLabel}</label>
                <input {...fieldProps('lastName')} type="text" autoComplete="family-name" />
                {fieldError('lastName')}
              </div>
            </div>
          )}

          <div className={styles.field}>
            <label htmlFor={`${id}-email`}>{text.emailLabel}</label>
            <input
              {...fieldProps('email')}
              ref={mode === 'login' ? firstFieldRef : undefined}
              type="email"
              autoComplete="email"
            />
            {fieldError('email')}
          </div>

          {mode === 'register' && (
            <div className={styles.field}>
              <label htmlFor={`${id}-username`}>{text.usernameLabel}</label>
              <input {...fieldProps('username')} type="text" autoComplete="username" />
              {fieldError('username') ?? <p className={styles.hint}>{text.usernameHint}</p>}
            </div>
          )}

          <div className={styles.field}>
            <label htmlFor={`${id}-password`}>{text.passwordLabel}</label>
            <div className={styles.passwordInput}>
              <input
                {...fieldProps('password')}
                type={passwordType}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              />
              <button
                type="button"
                className={styles.reveal}
                aria-label={isPasswordVisible ? text.hidePassword : text.showPassword}
                aria-pressed={isPasswordVisible}
                onClick={() => setIsPasswordVisible((visible) => !visible)}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
                  <circle cx="12" cy="12" r="3" />
                  {isPasswordVisible && <path d="M4 4l16 16" />}
                </svg>
              </button>
            </div>
            {fieldError('password') ?? (mode === 'register' && <p className={styles.hint}>{text.passwordHint}</p>)}
          </div>

          {mode === 'register' && (
            <>
              <div className={styles.field}>
                <label htmlFor={`${id}-passwordConfirm`}>{text.passwordConfirmLabel}</label>
                <input {...fieldProps('passwordConfirm')} type={passwordType} autoComplete="new-password" />
                {fieldError('passwordConfirm')}
              </div>

              <fieldset className={styles.fieldset}>
                <legend>{text.schoolClassLegend}</legend>
                <p className={styles.hint}>{text.schoolClassHint}</p>
                <div className={styles.field}>
                  <label htmlFor={`${id}-school`}>{text.schoolLabel}</label>
                  <input
                    {...fieldProps('school')}
                    type="text"
                    autoComplete="organization"
                    placeholder={text.schoolPlaceholder}
                  />
                  {fieldError('school')}
                </div>
                <div className={styles.row}>
                  <div className={styles.field}>
                    <label htmlFor={`${id}-grade`}>{text.gradeLabel}</label>
                    <select {...fieldProps('grade')}>
                      <option value="">{text.emptyOption}</option>
                      {GRADES.map((grade) => (
                        <option key={grade} value={grade}>
                          {text.gradeOption(grade)}
                        </option>
                      ))}
                    </select>
                    {fieldError('grade')}
                  </div>
                  <div className={styles.field}>
                    <label htmlFor={`${id}-classLetter`}>{text.classLetterLabel}</label>
                    <select {...fieldProps('classLetter')}>
                      <option value="">{text.emptyOption}</option>
                      {CLASS_LETTERS.map((letter) => (
                        <option key={letter} value={letter}>
                          {letter}
                        </option>
                      ))}
                    </select>
                    {fieldError('classLetter')}
                  </div>
                </div>
              </fieldset>
            </>
          )}

          {formError && (
            <p className={styles.formError} role="alert">
              {formError}
            </p>
          )}

          <button type="submit" className={styles.submit} disabled={isSubmitting} aria-busy={isSubmitting}>
            {isSubmitting && <span className={styles.spinner} aria-hidden="true" />}
            {content.submit}
          </button>
        </form>

        <p className={styles.switch}>
          {content.switchQuestion}{' '}
          <button type="button" onClick={switchMode}>
            {content.switchAction}
          </button>
        </p>
      </div>
    </Modal>
  );
}

export default AuthDialog;
