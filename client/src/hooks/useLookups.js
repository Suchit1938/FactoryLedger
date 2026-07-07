import { useState, useEffect, useCallback } from 'react';
import { customerApi, productApi, settingsApi } from '../services/api';

/**
 * Custom hook to load lookup data for New Bill page.
 * Returns customers, products, default amounts, loading flag, error, and a reload function.
 */
export default function useLookups() {
  const [customers, setCustomers] = useState([]);
  const [products, setProducts] = useState([]);
  const [defaultAmounts, setDefaultAmounts] = useState({ discount: '0', tax: '0' });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const [customerResponse, productResponse, settingsResponse] = await Promise.all([
        customerApi.list({ status: 'active' }),
        productApi.list({ status: 'active' }),
        settingsApi.get(),
      ]);
      setCustomers(customerResponse.customers);
      setProducts(productResponse.products);
      const defaultDiscount = String(settingsResponse.settings.defaultDiscount || 0);
      const defaultTax = String(settingsResponse.settings.defaultTax || 0);
      setDefaultAmounts({ discount: defaultDiscount, tax: defaultTax });
    } catch (apiError) {
      setError(apiError.response?.data?.message || 'Unable to load customers/products');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return { customers, products, defaultAmounts, isLoading, error, reload: load };
}
