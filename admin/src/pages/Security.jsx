import TwoStepSignIn from '../components/TwoStepSignIn';
import { PageHeader } from '../components/finance/ui';

const Security = () => (
  <main className="m-5 w-full max-w-4xl">
    <PageHeader title="Sign-in Security" subtitle="Protect your own account." />
    <TwoStepSignIn />
  </main>
);

export default Security;
