import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import './styles.css';

import { AuthProvider } from './auth/AuthContext.jsx';
import ProtectedRoute from './auth/ProtectedRoute.jsx';
import AppLayout from './components/AppLayout.jsx';
import ToastProvider from './components/ToastProvider.jsx';
import Dashboard from './pages/Dashboard.jsx';
import BillHistory from './pages/BillHistory.jsx';
import DailyRegister from './pages/DailyRegister.jsx';
import Dues from './pages/Dues.jsx';
import Expenses from './pages/Expenses.jsx';
import Login from './pages/Login.jsx';
import Customers from './pages/Customers.jsx';
import Inventory from './pages/Inventory.jsx';
import NewBill from './pages/NewBill.jsx';
import NewPurchase from './pages/NewPurchase.jsx';
import Payments from './pages/Payments.jsx';
import PurchaseHistory from './pages/PurchaseHistory.jsx';
import Reports from './pages/Reports.jsx';
import Settings from './pages/Settings.jsx';
import SupplierDues from './pages/SupplierDues.jsx';
import SupplierPayments from './pages/SupplierPayments.jsx';
import Suppliers from './pages/Suppliers.jsx';
import { registerServiceWorker } from './utils/pwa.js';

registerServiceWorker();

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route element={<ProtectedRoute />}>
              <Route element={<AppLayout />}>
                <Route index element={<Navigate to="/dashboard" replace />} />
                <Route path="/dashboard" element={<Dashboard />} />
                <Route path="/daily-register" element={<DailyRegister />} />
                <Route path="/customers" element={<Customers />} />
                <Route path="/inventory" element={<Inventory />} />
                <Route path="/new-bill" element={<NewBill />} />
                <Route path="/bill-history" element={<BillHistory />} />
                <Route path="/payments" element={<Payments />} />
                <Route path="/dues" element={<Dues />} />
                <Route path="/reports" element={<Reports />} />
                <Route element={<ProtectedRoute allowedRoles={['owner']} />}>
                  <Route path="/expenses" element={<Expenses />} />
                  <Route path="/suppliers" element={<Suppliers />} />
                  <Route path="/new-purchase" element={<NewPurchase />} />
                  <Route path="/purchase-history" element={<PurchaseHistory />} />
                  <Route path="/supplier-payments" element={<SupplierPayments />} />
                  <Route path="/supplier-dues" element={<SupplierDues />} />
                  <Route path="/settings" element={<Settings />} />
                </Route>
              </Route>
            </Route>
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
