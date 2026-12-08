import type { AuthUser, ProfileData } from '@/api/types';
import { gameText } from './gameText';

// Enaka pravila kot v backendu, da učenec napako vidi takoj
const NAME_PATTERN = /^\p{L}[\p{L}\p{M}' -]{0,99}$/u;
const MIN_SCHOOL_LENGTH = 2;
const MAX_SCHOOL_LENGTH = 150;
export const GRADES = ['1', '2', '3', '4'];
export const CLASS_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

export type ProfileField = 'firstName' | 'lastName' | 'school' | 'grade' | 'classLetter';
export type ProfileValues = Record<ProfileField, string>;

const errors = gameText.auth.errors;

const normalizeSchool = (school: string) => school.trim().replace(/\s+/g, ' ');

export const profileValues = (user: AuthUser): ProfileValues => ({
  firstName: user.firstName ?? '',
  lastName: user.lastName ?? '',
  school: user.school ?? '',
  grade: user.grade ? String(user.grade) : '',
  classLetter: user.classLetter ?? '',
});

export const validateProfile = (values: ProfileValues) => {
  const fieldErrors: Partial<Record<ProfileField, string>> = {};
  if (!NAME_PATTERN.test(values.firstName.trim())) {
    fieldErrors.firstName = errors.firstName;
  }
  if (!NAME_PATTERN.test(values.lastName.trim())) {
    fieldErrors.lastName = errors.lastName;
  }

  // Šola, letnik in oddelek so neobvezni, a vpisani vsi trije ali noben
  const school = normalizeSchool(values.school);
  if (school || values.grade || values.classLetter) {
    if (school.length < MIN_SCHOOL_LENGTH || school.length > MAX_SCHOOL_LENGTH) {
      fieldErrors.school = errors.school;
    }
    if (!values.grade) fieldErrors.grade = errors.grade;
    if (!values.classLetter) fieldErrors.classLetter = errors.classLetter;
  }
  return fieldErrors;
};

export const toProfileData = (values: ProfileValues): ProfileData => {
  const school = normalizeSchool(values.school);
  return {
    firstName: values.firstName.trim(),
    lastName: values.lastName.trim(),
    ...(school && { school, grade: Number(values.grade), classLetter: values.classLetter }),
  };
};
