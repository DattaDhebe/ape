import test from 'node:test';
import { check } from './check.mjs';
import { createSaveButton } from './save.mjs';

test('prevent duplicate saves and allow independent saves and retries', () => check(createSaveButton));
