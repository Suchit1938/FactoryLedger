import React, { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { FieldError, fieldProps } from '../components/FieldError.jsx';
import { useToast } from '../components/ToastProvider.jsx';

function validateLoginField(name, value) {
  const trimmedValue = String(value || '').trim();

  if (name === 'email') {
    if (!trimmedValue) {
      return 'Email is required';
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedValue)) {
      return 'Enter a valid email address';
    }
  }

  if (name === 'password' && !value) {
    return 'Password is required';
  }

  return '';
}

function Login() {
  const { isAuthenticated, login } = useAuth();
  const toast = useToast();
  const location = useLocation();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: '', password: '' });
  const [touched, setTouched] = useState({});
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const redirectTo = location.state?.from?.pathname || '/dashboard';
  const fieldErrors = {
    email: validateLoginField('email', form.email),
    password: validateLoginField('password', form.password),
  };

  if (isAuthenticated) {
    return <Navigate to={redirectTo} replace />;
  }

  function updateField(event) {
    const { name, value } = event.target;
    setTouched((current) => ({ ...current, [name]: true }));
    setError('');
    setForm((current) => ({
      ...current,
      [name]: value,
    }));
  }

  function touchField(event) {
    setTouched((current) => ({ ...current, [event.target.name]: true }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setTouched({ email: true, password: true });
    setError('');

    const validationError = fieldErrors.email || fieldErrors.password;
    if (validationError) {
      setError(validationError);
      toast.warning(validationError);
      return;
    }

    setIsSubmitting(true);

    try {
      await login(form);
      toast.success('Welcome back. Opening your owner console.');
      navigate(redirectTo, { replace: true });
    } catch (apiError) {
      const message = apiError.response?.data?.message || 'Unable to sign in';
      setError(message);
      toast.error(message);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="login-screen">
      <section className="login-panel" aria-labelledby="login-title">
        <div className="login-copy">
          <span className="brand-mark">
            <img alt="FactoryLedger logo" src="/factoryledger-logo.png" />
          </span>
          <h1 id="login-title">FactoryLedger</h1>
          <p>Digital billing, stock, and due tracking for the factory owner.</p>
          <div className="login-proof">
            <span>Bill</span>
            <span>Collect</span>
            <span>Restock</span>
          </div>
        </div>

        <form className="login-form" onSubmit={handleSubmit} noValidate>
          <label>
            Email
            <input
              autoComplete="email"
              name="email"
              onBlur={touchField}
              onChange={updateField}
              required
              type="email"
              value={form.email}
              {...fieldProps(touched.email ? fieldErrors.email : '', 'login-email-error')}
            />
            <FieldError id="login-email-error" message={touched.email ? fieldErrors.email : ''} />
          </label>

          <div className="login-password-field">
            <label htmlFor="login-password">Password</label>
            <div className="selector-with-action">
              <input
                autoComplete="current-password"
                id="login-password"
                name="password"
                onBlur={touchField}
                onChange={updateField}
                required
                type={showPassword ? 'text' : 'password'}
                value={form.password}
                {...fieldProps(touched.password ? fieldErrors.password : '', 'login-password-error')}
              />
              <button
                aria-label={showPassword ? 'Hide' : 'Show'}
                className="action-icon-btn login-password-toggle"
                title={showPassword ? 'Hide secret' : 'Show secret'}
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
              >
                {showPassword ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
              </button>
            </div>
            <FieldError id="login-password-error" message={touched.password ? fieldErrors.password : ''} />
          </div>

          {error ? <p className="form-error">{error}</p> : null}

          <button disabled={isSubmitting} type="submit">
            {isSubmitting ? 'Signing in...' : 'Sign in'}
          </button>
        </form>
      </section>
    </main>
  );
}

export default Login;
