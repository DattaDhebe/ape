import { types } from 'node:util';
import { testSummary } from './test-request.mjs';

const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);

const messages = {
  en: ['Changes saved. Project tests passed', 'Additional regression checks passed'],
  es: ['Cambios guardados. Pruebas del proyecto superadas', 'Pruebas de regresión adicionales superadas'],
  fr: ['Modifications enregistrées. Tests du projet réussis', 'Tests de régression supplémentaires réussis'],
};

export function confirmation(language, suite, regression) {
  if (typeof language !== 'string' || !Object.hasOwn(messages, language) ||
      !testSummary(suite) || !testSummary(regression) ||
      suite.total !== suite.passed || regression.total !== regression.passed) return null;
  const [saved, extra] = messages[language];
  return saved + ' (' + suite.total + '/' + suite.total + '). ' +
    extra + ' (' + regression.total + '/' + regression.total + ').';
}

// Create once per authorized, serialized task. A trusted host owns the
// permissions, immutable test sets, save acknowledgments, isolation, time
// limits and revision covering the project. Never infer consent from text.
// Returning null keeps the normal continuation. No extra call is requested.
export function finishOnSave(options) {
  const { approved, countsOnly, language, original, revision, check, regression, signal } = fields(options);
  const enabled = approved === true && countsOnly === true && digest(original) &&
    typeof language === 'string' && Object.hasOwn(messages, language) &&
    [revision, check, regression].every(fn => typeof fn === 'function') &&
    (signal === undefined || (!types.isProxy(signal) && signal instanceof AbortSignal));
  const aborted = () => {
    if (signal === undefined) return false;
    try { return Object.getOwnPropertyDescriptor(AbortSignal.prototype, 'aborted').get.call(signal); }
    catch { return true; }
  };
  const seen = new Set();
  let busy = false, closed = !enabled;
  return async function afterSave(input) {
    const event = fields(input);
    if (busy) closed = true;
    if (closed || aborted() || event?.drained !== true || event.singleSave !== true ||
        event.confirmed !== true || !digest(event.revision) || event.revision === original) return null;
    const saved = event.revision;
    if (seen.has(saved)) return null;
    busy = true;
    seen.add(saved);
    const stable = async () => saved === await revision() && !closed && !aborted();
    try {
      if (!await stable()) return null;
      const project = await check();
      if (!testSummary(project) || project.total !== project.passed) return null;
      const suite = structuredClone(project);
      if (!testSummary(suite) || !await stable()) return null;
      const extra = await regression();
      if (!testSummary(extra)) return null;
      const verified = structuredClone(extra);
      const text = confirmation(language, suite, verified);
      if (!text) return null;
      if (!await stable()) return null;
      closed = true;
      return { text, suite, regression: verified };
    } catch {
      closed = true;
      return null;
    } finally {
      busy = false;
    }
  };
}

function fields(value) {
  const data = Object.create(null);
  if (!value || typeof value !== 'object' || types.isProxy(value) || Array.isArray(value) ||
      ![null, Object.prototype].includes(Object.getPrototypeOf(value))) return data;
  for (const key of Object.keys(value)) {
    const desc = Object.getOwnPropertyDescriptor(value, key);
    if (!Object.hasOwn(desc, 'value')) return Object.create(null);
    data[key] = desc.value;
  }
  return data;
}
