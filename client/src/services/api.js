import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api',
});

export function setAuthToken(token) {
  if (token) {
    api.defaults.headers.common.Authorization = `Bearer ${token}`;
    return;
  }

  delete api.defaults.headers.common.Authorization;
}

export const authApi = {
  async login(credentials) {
    const response = await api.post('/auth/login', credentials);
    return response.data;
  },
  async me() {
    const response = await api.get('/auth/me');
    return response.data;
  },
};

export const customerApi = {
  async list(params = {}) {
    const response = await api.get('/customers', { params });
    return response.data;
  },
  async create(payload) {
    const response = await api.post('/customers', payload);
    return response.data;
  },
  async update(id, payload) {
    const response = await api.put(`/customers/${id}`, payload);
    return response.data;
  },
  async deactivate(id) {
    const response = await api.patch(`/customers/${id}/deactivate`);
    return response.data;
  },
  async updateFollowUp(id, payload) {
    const response = await api.patch(`/customers/${id}/follow-up`, payload);
    return response.data;
  },
  async statement(id, params = {}) {
    const response = await api.get(`/customers/${id}/statement`, { params });
    return response.data;
  },
};

export const productApi = {
  async list(params = {}) {
    const response = await api.get('/products', { params });
    return response.data;
  },
  async get(id) {
    const response = await api.get(`/products/${id}`);
    return response.data;
  },
  async create(payload) {
    const response = await api.post('/products', payload);
    return response.data;
  },
  async update(id, payload) {
    const response = await api.put(`/products/${id}`, payload);
    return response.data;
  },
  async stockIn(id, payload) {
    const response = await api.patch(`/products/${id}/stock-in`, payload);
    return response.data;
  },
  async stockAdjust(id, payload) {
    const response = await api.patch(`/products/${id}/stock-adjust`, payload);
    return response.data;
  },
  async bulkStockIn(payload) {
    const response = await api.post('/products/bulk-stock-in', payload);
    return response.data;
  },
  async physicalCount(payload) {
    const response = await api.post('/products/physical-count', payload);
    return response.data;
  },
  async transfer(id, payload) {
    const response = await api.post(`/products/${id}/transfer`, payload);
    return response.data;
  },
  async deactivate(id) {
    const response = await api.patch(`/products/${id}/deactivate`);
    return response.data;
  },
};

export const billApi = {
  async list(params = {}) {
    const response = await api.get('/bills', { params });
    return response.data;
  },
  async customerLastRates(customerId) {
    const response = await api.get('/bills/customer-last-rates', {
      params: { customer: customerId },
    });
    return response.data;
  },
  async get(id) {
    const response = await api.get(`/bills/${id}`);
    return response.data;
  },
  async create(payload) {
    const response = await api.post('/bills', payload);
    return response.data;
  },
  async cancel(id, payload) {
    const response = await api.patch(`/bills/${id}/cancel`, payload);
    return response.data;
  },
  async whatsappStatus() {
    const response = await api.get('/bills/whatsapp-status');
    return response.data;
  },
  async sendWhatsApp(id, payload = {}) {
    const response = await api.post(`/bills/${id}/send-whatsapp`, payload);
    return response.data;
  },
};

export const paymentApi = {
  async list(params = {}) {
    const response = await api.get('/payments', { params });
    return response.data;
  },
  async create(payload) {
    const response = await api.post('/payments', payload);
    return response.data;
  },
  async reverse(id, payload) {
    const response = await api.patch(`/payments/${id}/reverse`, payload);
    return response.data;
  },
  async dues(params = {}) {
    const response = await api.get('/payments/dues', { params });
    return response.data;
  },
};

export const reportApi = {
  async dashboard() {
    const response = await api.get('/reports/dashboard');
    return response.data;
  },
  async dailyRegister(params = {}) {
    const response = await api.get('/reports/daily-register', { params });
    return response.data;
  },
  async sales(params = {}) {
    const response = await api.get('/reports/sales', { params });
    return response.data;
  },
  async purchases(params = {}) {
    const response = await api.get('/reports/purchases', { params });
    return response.data;
  },
  async customerDues(params = {}) {
    const response = await api.get('/reports/customer-dues', { params });
    return response.data;
  },
  async supplierDues(params = {}) {
    const response = await api.get('/reports/supplier-dues', { params });
    return response.data;
  },
  async profit(params = {}) {
    const response = await api.get('/reports/profit', { params });
    return response.data;
  },
  async expenses(params = {}) {
    const response = await api.get('/reports/expenses', { params });
    return response.data;
  },
  async stockMovements(params = {}) {
    const response = await api.get('/reports/stock-movements', { params });
    return response.data;
  },
  async lowStock(params = {}) {
    const response = await api.get('/reports/low-stock', { params });
    return response.data;
  },
  async productSales(params = {}) {
    const response = await api.get('/reports/product-sales', { params });
    return response.data;
  },
};

export const settingsApi = {
  async get() {
    const response = await api.get('/settings');
    return response.data;
  },
  async update(payload) {
    const response = await api.put('/settings', payload);
    return response.data;
  },
};

export const supplierApi = {
  async list(params = {}) {
    const response = await api.get('/suppliers', { params });
    return response.data;
  },
  async get(id) {
    const response = await api.get(`/suppliers/${id}`);
    return response.data;
  },
  async create(payload) {
    const response = await api.post('/suppliers', payload);
    return response.data;
  },
  async update(id, payload) {
    const response = await api.put(`/suppliers/${id}`, payload);
    return response.data;
  },
  async deactivate(id) {
    const response = await api.patch(`/suppliers/${id}/deactivate`);
    return response.data;
  },
  async statement(id, params = {}) {
    const response = await api.get(`/suppliers/${id}/statement`, { params });
    return response.data;
  },
};

export const purchaseApi = {
  async list(params = {}) {
    const response = await api.get('/purchases', { params });
    return response.data;
  },
  async get(id) {
    const response = await api.get(`/purchases/${id}`);
    return response.data;
  },
  async create(payload) {
    const response = await api.post('/purchases', payload);
    return response.data;
  },
  async cancel(id, payload) {
    const response = await api.patch(`/purchases/${id}/cancel`, payload);
    return response.data;
  },
};

export const supplierPaymentApi = {
  async list(params = {}) {
    const response = await api.get('/supplier-payments', { params });
    return response.data;
  },
  async create(payload) {
    const response = await api.post('/supplier-payments', payload);
    return response.data;
  },
  async reverse(id, payload) {
    const response = await api.patch(`/supplier-payments/${id}/reverse`, payload);
    return response.data;
  },
  async dues(params = {}) {
    const response = await api.get('/supplier-payments/dues', { params });
    return response.data;
  },
};

export const expenseApi = {
  async list(params = {}) {
    const response = await api.get('/expenses', { params });
    return response.data;
  },
  async create(payload) {
    const response = await api.post('/expenses', payload);
    return response.data;
  },
  async logMonthlyRent(payload) {
    const response = await api.post('/expenses/log-monthly-rent', payload);
    return response.data;
  },
  async remove(id) {
    const response = await api.delete(`/expenses/${id}`);
    return response.data;
  },
};

export const staffApi = {
  async list() {
    const response = await api.get('/staff');
    return response.data;
  },
  async create(payload) {
    const response = await api.post('/staff', payload);
    return response.data;
  },
  async update(id, payload) {
    const response = await api.patch(`/staff/${id}`, payload);
    return response.data;
  },
};

export const adminApi = {
  async auditLogs(params = {}) {
    const response = await api.get('/admin/audit-logs', { params });
    return response.data;
  },
  async backup() {
    const response = await api.get('/admin/backup');
    return response.data;
  },
};

export default api;
