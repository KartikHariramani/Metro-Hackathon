import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import { ProtectedRoute } from './routes/ProtectedRoute';
import { LandingPage } from './pages/public/LandingPage';
import { LoginPage } from './pages/public/LoginPage';
import { RegisterPage } from './pages/public/RegisterPage';
import { OnboardingPage } from './pages/public/OnboardingPage';
import { FactoryDashboard } from './pages/factory/FactoryDashboard';
import { SOSPage } from './pages/factory/SOSPage';
import { BorrowPage } from './pages/factory/BorrowPage';
import { CorridorRelayPage } from './pages/factory/CorridorRelayPage';
import { TrackingPage } from './pages/tracking/TrackingPage';
import { SupplierDashboard } from './pages/supplier/SupplierDashboard';
import { RegisterScanPage } from './pages/supplier/RegisterScanPage';
import { ReferralPage } from './pages/referral/ReferralPage';
import { DriverDashboard } from './pages/driver/DriverDashboard';
import { AdminDashboard } from './pages/admin/AdminDashboard';

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/onboarding" element={<ProtectedRoute><OnboardingPage /></ProtectedRoute>} />
          <Route path="/factory" element={<ProtectedRoute allowedRoles={['factory']}><FactoryDashboard /></ProtectedRoute>} />
          <Route path="/factory/dashboard" element={<ProtectedRoute allowedRoles={['factory']}><FactoryDashboard /></ProtectedRoute>} />
          <Route path="/sos" element={<ProtectedRoute allowedRoles={['factory']}><SOSPage /></ProtectedRoute>} />
          <Route path="/borrow" element={<ProtectedRoute allowedRoles={['factory']}><BorrowPage /></ProtectedRoute>} />
          <Route path="/corridor" element={<ProtectedRoute allowedRoles={['factory']}><CorridorRelayPage /></ProtectedRoute>} />
          <Route path="/track/:id" element={<ProtectedRoute allowedRoles={['factory', 'supplier', 'driver']}><TrackingPage /></ProtectedRoute>} />
          <Route path="/register-scan" element={<ProtectedRoute allowedRoles={['supplier']}><RegisterScanPage /></ProtectedRoute>} />
          <Route path="/referrals" element={<ProtectedRoute allowedRoles={['factory', 'supplier', 'driver', 'admin']}><ReferralPage /></ProtectedRoute>} />
          <Route path="/supplier" element={<ProtectedRoute allowedRoles={['supplier']}><SupplierDashboard /></ProtectedRoute>} />
          <Route path="/supplier/dashboard" element={<ProtectedRoute allowedRoles={['supplier']}><SupplierDashboard /></ProtectedRoute>} />
          <Route path="/driver" element={<ProtectedRoute allowedRoles={['driver']}><DriverDashboard /></ProtectedRoute>} />
          <Route path="/driver/dashboard" element={<ProtectedRoute allowedRoles={['driver']}><DriverDashboard /></ProtectedRoute>} />
          <Route path="/admin" element={<ProtectedRoute allowedRoles={['admin']}><AdminDashboard /></ProtectedRoute>} />
          <Route path="/admin/dashboard" element={<ProtectedRoute allowedRoles={['admin']}><AdminDashboard /></ProtectedRoute>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
