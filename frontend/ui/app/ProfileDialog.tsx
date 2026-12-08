'use client';

import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Modal } from '@meridiani/components';
import { ApiError } from '@/api/api';
import { getMyGameResults, getMyLatestResults, getMyResults } from '@/api/apiQuestionsService';
import type { AuthUser, MyGameResult, MyResult, ProfileData } from '@/api/types';
import { gameText } from './gameText';
import {
  CLASS_LETTERS,
  GRADES,
  profileValues,
  toProfileData,
  validateProfile,
  type ProfileField,
  type ProfileValues,
} from './profileForm';
import { GAME_MODES } from './useGame';
import authStyles from './AuthDialog.module.css';
import styles from './ProfileDialog.module.css';

const text = gameText.profile;
const authText = gameText.auth;

const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 128;

type Screen = 'profile' | 'settings' | 'details' | 'password' | 'delete' | 'results';
type PlayedMode = MyResult & { key: string; name: string; icon: string };

const resultKey = ({ gameModeId, region }: MyResult) => `${gameModeId}-${region}`;

const fullName = (user: AuthUser) => [user.firstName, user.lastName].filter(Boolean).join(' ');

const errorText = (error: unknown) => (error instanceof ApiError ? error.message : authText.errors.unavailable);

type ProfileDialogProps = {
  user: AuthUser;
  onClose: () => void;
  onSave: (data: ProfileData) => Promise<void>;
  onChangePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  onDelete: (password: string) => Promise<void>;
  onLogout: () => void;
};

function ProfileDialog({ user, onClose, onSave, onChangePassword, onDelete, onLogout }: ProfileDialogProps) {
  const [screen, setScreen] = useState<Screen>('profile');
  // Sporočilo o uspehu, ki se pokaže na zaslonu po vrnitvi
  const [notice, setNotice] = useState<string | null>(null);
  // null med nalaganjem
  const [results, setResults] = useState<MyResult[] | null>(null);
  const [resultsError, setResultsError] = useState(false);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const isFirstScreen = useRef(true);
  const id = useId();
  const titleId = `${id}-title`;

  useEffect(() => {
    void getMyResults()
      .then(setResults)
      .catch(() => setResultsError(true));
  }, []);

  // Ob menjavi zaslona gre fokus na naslov, da bralnik zaslona prebere novo vsebino
  useEffect(() => {
    if (isFirstScreen.current) {
      isFirstScreen.current = false;
      return;
    }
    titleRef.current?.focus();
  }, [screen]);

  // Vrstni red načinov kot v meniju
  const playedModes: PlayedMode[] = GAME_MODES.flatMap((mode) =>
    (results ?? [])
      .filter((result) => result.gameModeId === mode.id)
      .map((result) => ({ ...result, key: resultKey(result), name: mode.name, icon: mode.icon })),
  );

  const openScreen = (next: Screen, message: string | null = null) => {
    setNotice(message);
    setScreen(next);
  };

  // Podzasloni urejanja se vrnejo v meni, meni in rezultati na profil
  const parentScreen: Screen = ['details', 'password', 'delete'].includes(screen) ? 'settings' : 'profile';

  const closeOnEscape = (event: KeyboardEvent) => {
    if (event.key === 'Escape') onClose();
  };

  const title = {
    profile: text.title,
    settings: text.settingsTitle,
    details: text.editTitle,
    password: text.changePassword,
    delete: text.deleteAccount,
    results: text.resultsTitle,
  }[screen];

  return (
    <Modal isOpen className={authStyles.dialog}>
      <div role="dialog" aria-modal="true" aria-labelledby={titleId} onKeyDown={closeOnEscape}>
        <button type="button" className={authStyles.close} aria-label={authText.closeLabel} onClick={onClose}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>

        <p className={authStyles.eyebrow}>{authText.eyebrow}</p>
        <div className={styles.titleRow}>
          {screen !== 'profile' && (
            <button
              type="button"
              className={styles.back}
              aria-label={text.backLabel}
              onClick={() => openScreen(parentScreen)}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M19 12H5m6-6-6 6 6 6" />
              </svg>
            </button>
          )}
          <h1 id={titleId} ref={titleRef} className={authStyles.title} tabIndex={-1}>
            {title}
          </h1>
        </div>

        {screen === 'profile' && (
          <>
            <section className={styles.section} aria-labelledby={`${id}-details`}>
              <div className={styles.sectionHeader}>
                <h2 id={`${id}-details`} className={styles.sectionTitle}>
                  {text.detailsTitle}
                </h2>
                <button type="button" className={styles.pill} onClick={() => openScreen('settings')}>
                  {text.edit}
                </button>
              </div>
              <dl className={styles.details}>
                <div>
                  <dt>{text.nameLabel}</dt>
                  <dd>{fullName(user) || text.notSet}</dd>
                </div>
                <div>
                  <dt>{authText.usernameLabel}</dt>
                  <dd>{user.username}</dd>
                </div>
                <div>
                  <dt>{authText.emailLabel}</dt>
                  <dd>{user.email}</dd>
                </div>
                <div>
                  <dt>{authText.schoolLabel}</dt>
                  <dd>{user.school ?? text.notSet}</dd>
                </div>
                <div>
                  <dt>{text.classLabel}</dt>
                  <dd>
                    {user.grade && user.classLetter ? text.classValue(user.grade, user.classLetter) : text.notSet}
                  </dd>
                </div>
              </dl>
              {notice && (
                <p className={styles.saved} role="status">
                  {notice}
                </p>
              )}
            </section>

            <section className={styles.section} aria-labelledby={`${id}-results`}>
              <div className={styles.sectionHeader}>
                <h2 id={`${id}-results`} className={styles.sectionTitle}>
                  {text.resultsTitle}
                </h2>
                {playedModes.length > 0 && (
                  <button type="button" className={styles.pill} onClick={() => openScreen('results')}>
                    {text.allResults}
                  </button>
                )}
              </div>
              {resultsError ? (
                <p className={authStyles.hint}>{text.resultsError}</p>
              ) : results === null ? (
                <p className={authStyles.hint}>{text.resultsLoading}</p>
              ) : playedModes.length === 0 ? (
                <p className={authStyles.hint}>{text.resultsEmpty}</p>
              ) : (
                <>
                  <p className={styles.subtitle}>{text.bestTitle}</p>
                  <ul className={styles.best}>
                    {playedModes.map((mode) => (
                      <li key={mode.key}>
                        <span>
                          <span aria-hidden="true">{mode.icon}</span> {mode.name}
                          <small>{gameText.regions[mode.region]}</small>
                        </span>
                        <strong>{mode.bestPoints.toLocaleString('sl-SI')}</strong>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>

            <button type="button" className={styles.logout} onClick={onLogout}>
              {text.logout}
            </button>
          </>
        )}

        {screen === 'settings' && (
          <div className={`${styles.section} ${styles.other}`}>
            <button type="button" className={styles.otherAction} onClick={() => openScreen('details')}>
              {text.editTitle}
            </button>
            <button type="button" className={styles.otherAction} onClick={() => openScreen('password')}>
              {text.changePassword}
            </button>
            <button
              type="button"
              className={`${styles.otherAction} ${styles.danger}`}
              onClick={() => openScreen('delete')}
            >
              {text.deleteAccount}
            </button>
            {notice && (
              <p className={styles.saved} role="status">
                {notice}
              </p>
            )}
          </div>
        )}

        {screen === 'details' && (
          <DetailsScreen
            user={user}
            onCancel={() => openScreen('settings')}
            onSave={async (data) => {
              await onSave(data);
              openScreen('profile', text.saved);
            }}
          />
        )}

        {screen === 'password' && (
          <PasswordScreen
            onCancel={() => openScreen('settings')}
            onChangePassword={async (currentPassword, newPassword) => {
              await onChangePassword(currentPassword, newPassword);
              openScreen('settings', text.passwordSaved);
            }}
          />
        )}

        {screen === 'delete' && <DeleteScreen onCancel={() => openScreen('settings')} onDelete={onDelete} />}

        {screen === 'results' && <ResultsScreen playedModes={playedModes} />}
      </div>
    </Modal>
  );
}

type DetailsScreenProps = {
  user: AuthUser;
  onCancel: () => void;
  onSave: (data: ProfileData) => Promise<void>;
};

function DetailsScreen({ user, onCancel, onSave }: DetailsScreenProps) {
  const [values, setValues] = useState<ProfileValues>(() => profileValues(user));
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<ProfileField, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const id = useId();

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;

    const errors = validateProfile(values);
    setFieldErrors(errors);
    setFormError(null);
    if (Object.keys(errors).length > 0) return;

    setIsSubmitting(true);
    try {
      await onSave(toProfileData(values));
    } catch (error) {
      setFormError(errorText(error));
      setIsSubmitting(false);
    }
  };

  const fieldProps = (field: ProfileField) => ({
    id: `${id}-${field}`,
    className: authStyles.input,
    value: values[field],
    onChange: (event: { target: { value: string } }) =>
      setValues((current) => ({ ...current, [field]: event.target.value })),
    'aria-invalid': fieldErrors[field] !== undefined,
    'aria-describedby': fieldErrors[field] ? `${id}-${field}-error` : undefined,
  });

  const fieldError = (field: ProfileField) =>
    fieldErrors[field] && (
      <p id={`${id}-${field}-error`} className={authStyles.fieldError}>
        {fieldErrors[field]}
      </p>
    );

  return (
    <>
      <form className={`${authStyles.form} ${styles.section}`} noValidate onSubmit={(event) => void submit(event)}>
        <div className={authStyles.row}>
          <div className={authStyles.field}>
            <label htmlFor={`${id}-firstName`}>{authText.firstNameLabel}</label>
            <input {...fieldProps('firstName')} type="text" autoComplete="given-name" />
            {fieldError('firstName')}
          </div>
          <div className={authStyles.field}>
            <label htmlFor={`${id}-lastName`}>{authText.lastNameLabel}</label>
            <input {...fieldProps('lastName')} type="text" autoComplete="family-name" />
            {fieldError('lastName')}
          </div>
        </div>

        <fieldset className={authStyles.fieldset}>
          <legend>{authText.schoolClassLegend}</legend>
          <p className={authStyles.hint}>{authText.schoolClassHint}</p>
          <div className={authStyles.field}>
            <label htmlFor={`${id}-school`}>{authText.schoolLabel}</label>
            <input
              {...fieldProps('school')}
              type="text"
              autoComplete="organization"
              placeholder={authText.schoolPlaceholder}
            />
            {fieldError('school')}
          </div>
          <div className={authStyles.row}>
            <div className={authStyles.field}>
              <label htmlFor={`${id}-grade`}>{authText.gradeLabel}</label>
              <select {...fieldProps('grade')}>
                <option value="">{authText.emptyOption}</option>
                {GRADES.map((grade) => (
                  <option key={grade} value={grade}>
                    {authText.gradeOption(grade)}
                  </option>
                ))}
              </select>
              {fieldError('grade')}
            </div>
            <div className={authStyles.field}>
              <label htmlFor={`${id}-classLetter`}>{authText.classLetterLabel}</label>
              <select {...fieldProps('classLetter')}>
                <option value="">{authText.emptyOption}</option>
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

        {formError && (
          <p className={authStyles.formError} role="alert">
            {formError}
          </p>
        )}

        <div className={styles.formActions}>
          <button type="submit" className={authStyles.submit} disabled={isSubmitting} aria-busy={isSubmitting}>
            {isSubmitting && <span className={authStyles.spinner} aria-hidden="true" />}
            {text.submit}
          </button>
          <button type="button" className={styles.secondary} onClick={onCancel}>
            {text.cancel}
          </button>
        </div>
      </form>
    </>
  );
}

type PasswordScreenProps = {
  onCancel: () => void;
  onChangePassword: (currentPassword: string, newPassword: string) => Promise<void>;
};

function PasswordScreen({ onCancel, onChangePassword }: PasswordScreenProps) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newPasswordConfirm, setNewPasswordConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const id = useId();

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;

    if (!currentPassword) return setError(authText.errors.currentPassword);
    if (newPassword.length < MIN_PASSWORD_LENGTH || newPassword.length > MAX_PASSWORD_LENGTH) {
      return setError(authText.errors.passwordLength);
    }
    if (newPassword !== newPasswordConfirm) return setError(authText.errors.passwordConfirm);

    setError(null);
    setIsSubmitting(true);
    try {
      await onChangePassword(currentPassword, newPassword);
    } catch (submitError) {
      setError(errorText(submitError));
      setIsSubmitting(false);
    }
  };

  return (
    <form className={`${authStyles.form} ${styles.section}`} noValidate onSubmit={(event) => void submit(event)}>
      <div className={authStyles.field}>
        <label htmlFor={`${id}-current`}>{text.currentPasswordLabel}</label>
        <PasswordInput
          id={`${id}-current`}
          autoComplete="current-password"
          value={currentPassword}
          onChange={setCurrentPassword}
        />
      </div>
      <div className={authStyles.field}>
        <label htmlFor={`${id}-new`}>{text.newPasswordLabel}</label>
        <PasswordInput id={`${id}-new`} autoComplete="new-password" value={newPassword} onChange={setNewPassword} />
        <p className={authStyles.hint}>{authText.passwordHint}</p>
      </div>
      <div className={authStyles.field}>
        <label htmlFor={`${id}-confirm`}>{text.newPasswordConfirmLabel}</label>
        <PasswordInput
          id={`${id}-confirm`}
          autoComplete="new-password"
          value={newPasswordConfirm}
          onChange={setNewPasswordConfirm}
        />
      </div>
      {error && (
        <p className={authStyles.formError} role="alert">
          {error}
        </p>
      )}
      <div className={styles.formActions}>
        <button type="submit" className={authStyles.submit} disabled={isSubmitting} aria-busy={isSubmitting}>
          {isSubmitting && <span className={authStyles.spinner} aria-hidden="true" />}
          {text.savePassword}
        </button>
        <button type="button" className={styles.secondary} onClick={onCancel}>
          {text.cancel}
        </button>
      </div>
    </form>
  );
}

type DeleteScreenProps = {
  onCancel: () => void;
  onDelete: (password: string) => Promise<void>;
};

function DeleteScreen({ onCancel, onDelete }: DeleteScreenProps) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const id = useId();

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;
    if (!password) return setError(authText.errors.passwordRequired);

    setError(null);
    setIsSubmitting(true);
    try {
      await onDelete(password);
    } catch (submitError) {
      setError(errorText(submitError));
      setIsSubmitting(false);
    }
  };

  return (
    <form className={`${authStyles.form} ${styles.section}`} noValidate onSubmit={(event) => void submit(event)}>
      <p className={styles.warning}>{text.deleteWarning}</p>
      <div className={authStyles.field}>
        <label htmlFor={`${id}-password`}>{text.deletePasswordLabel}</label>
        <PasswordInput id={`${id}-password`} autoComplete="current-password" value={password} onChange={setPassword} />
      </div>
      {error && (
        <p className={authStyles.formError} role="alert">
          {error}
        </p>
      )}
      <div className={styles.formActions}>
        <button type="submit" className={styles.deleteButton} disabled={isSubmitting} aria-busy={isSubmitting}>
          {isSubmitting && <span className={authStyles.spinner} aria-hidden="true" />}
          {text.deleteConfirm}
        </button>
        <button type="button" className={styles.secondary} onClick={onCancel}>
          {text.cancel}
        </button>
      </div>
    </form>
  );
}

type PasswordInputProps = {
  id: string;
  autoComplete: string;
  value: string;
  onChange: (value: string) => void;
};

// Polje za geslo z gumbom za prikaz, kot pri prijavi
function PasswordInput({ id, autoComplete, value, onChange }: PasswordInputProps) {
  const [isVisible, setIsVisible] = useState(false);

  return (
    <div className={authStyles.passwordInput}>
      <input
        id={id}
        className={authStyles.input}
        type={isVisible ? 'text' : 'password'}
        autoComplete={autoComplete}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      <button
        type="button"
        className={authStyles.reveal}
        aria-label={isVisible ? authText.hidePassword : authText.showPassword}
        aria-pressed={isVisible}
        onClick={() => setIsVisible((visible) => !visible)}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
          <circle cx="12" cy="12" r="3" />
          {isVisible && <path d="M4 4l16 16" />}
        </svg>
      </button>
    </div>
  );
}

const ALL_RESULTS_KEY = 'all';

function ResultsScreen({ playedModes }: { playedModes: PlayedMode[] }) {
  const [selectedKey, setSelectedKey] = useState(ALL_RESULTS_KEY);
  // Naložene igre po načinu
  const [games, setGames] = useState<Record<string, MyGameResult[] | 'error'>>({});
  const id = useId();
  const isAll = selectedKey === ALL_RESULTS_KEY;
  // Kategorije v izbiri so načini igre, celine istega načina se seštejejo
  const categories = GAME_MODES.flatMap((mode) => {
    const modeResults = playedModes.filter((result) => result.gameModeId === mode.id);
    return modeResults.length > 0
      ? [{ key: String(mode.id), name: mode.name, games: modeResults.reduce((sum, result) => sum + result.games, 0) }]
      : [];
  });
  const selected = categories.find((category) => category.key === selectedKey);
  const selectedGames = games[selectedKey];
  const gameModeId = selected ? Number(selected.key) : undefined;

  useEffect(() => {
    const request =
      selectedKey === ALL_RESULTS_KEY
        ? getMyLatestResults()
        : gameModeId !== undefined
          ? getMyGameResults(gameModeId)
          : null;
    if (!request) return;
    void request
      .then((loaded) => setGames((current) => ({ ...current, [selectedKey]: loaded })))
      .catch(() => setGames((current) => ({ ...current, [selectedKey]: 'error' })));
  }, [selectedKey, gameModeId]);

  const modeName = (game: MyGameResult) => {
    const mode = playedModes.find((item) => item.gameModeId === game.gameModeId && item.region === game.region);
    return (
      mode && (
        <>
          {mode.name}
          <small>{gameText.regions[mode.region]}</small>
        </>
      )
    );
  };

  return (
    <div className={styles.section}>
      <div className={authStyles.field}>
        <label htmlFor={`${id}-category`}>{text.categoryLabel}</label>
        <select
          id={`${id}-category`}
          className={authStyles.input}
          value={selectedKey}
          onChange={(event) => setSelectedKey(event.target.value)}
        >
          <option value={ALL_RESULTS_KEY}>{text.allResults}</option>
          {categories.map((category) => (
            <option key={category.key} value={category.key}>
              {category.name}
            </option>
          ))}
        </select>
      </div>

      <p className={styles.subtitle}>{isAll ? text.latestGames : selected && text.gamesCount(selected.games)}</p>

      {selectedGames === 'error' ? (
        <p className={authStyles.hint}>{text.resultsError}</p>
      ) : selectedGames === undefined ? (
        <p className={authStyles.hint}>{text.resultsLoading}</p>
      ) : (
        <table className={styles.games}>
          <thead>
            <tr>
              <th scope="col">{isAll ? text.categoryLabel : text.rankHeader}</th>
              {!isAll && (
                <th scope="col" className={styles.region}>
                  {text.regionHeader}
                </th>
              )}
              <th scope="col">{text.pointsHeader}</th>
              <th scope="col">{text.correctHeader}</th>
              <th scope="col">{text.dateHeader}</th>
            </tr>
          </thead>
          <tbody>
            {selectedGames.map((game, index) => (
              <tr key={game.createdAt}>
                <td>{isAll ? modeName(game) : `${index + 1}.`}</td>
                {!isAll && <td className={styles.region}>{gameText.regions[game.region]}</td>}
                <td>{game.points.toLocaleString('sl-SI')}</td>
                <td>
                  {game.correctAnswers}/{game.totalQuestions}
                </td>
                <td>{new Date(game.createdAt).toLocaleDateString('sl-SI')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

export default ProfileDialog;
