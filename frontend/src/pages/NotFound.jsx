import { Link } from 'react-router-dom';
import { FuelIcon } from '../components/icons.jsx';

export default function NotFound() {
  return (
    <section className="mx-auto w-full max-w-2xl px-4 py-16 text-center sm:px-6">
      <div className="card">
        <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-brand-50 text-brand-600">
          <FuelIcon className="h-8 w-8" />
        </span>
        <p className="mt-5 text-sm font-semibold uppercase tracking-widest text-brand-600">
          404
        </p>
        <h1 className="mt-2 text-3xl font-extrabold text-charcoal">
          This road doesn’t exist
        </h1>
        <p className="mt-2 text-stone-600">
          The page you’re looking for isn’t here. Head back to earn or check
          your points.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link to="/" className="btn-primary">
            Back to home
          </Link>
          <Link to="/lookup" className="btn-outline">
            Check my rewards
          </Link>
        </div>
      </div>
    </section>
  );
}