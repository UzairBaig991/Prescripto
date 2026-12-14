import { passwordProblem, passwordScore, SCORE_LABELS } from '../utils/password';

const BAR_COLORS = ['bg-gray-200', 'bg-red-500', 'bg-amber-500', 'bg-emerald-500', 'bg-emerald-600'];
const TEXT_COLORS = ['text-gray-500', 'text-red-600', 'text-amber-700', 'text-emerald-700', 'text-emerald-700'];

/** Live strength meter + the first rule still failing, shown under a new-password field. */
const PasswordStrength = ({ password, email = '', name = '', id }) => {
  if (!password) return null;
  const context = { email, name };
  const score = passwordScore(password, context);
  const problem = passwordProblem(password, context);

  return (
    <div className="mt-2 w-full" id={id} aria-live="polite">
      <div className="flex gap-1" aria-hidden="true">
        {[1, 2, 3, 4].map((step) => (
          <span
            key={step}
            className={`h-1.5 flex-1 rounded-full transition-colors ${step <= score ? BAR_COLORS[score] : 'bg-gray-200'}`}
          />
        ))}
      </div>
      <p className={`mt-1 text-xs ${TEXT_COLORS[score]}`}>
        {problem ? problem : `${SCORE_LABELS[score]} password`}
      </p>
    </div>
  );
};

export default PasswordStrength;
