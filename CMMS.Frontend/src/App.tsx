import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { PublicLayout } from './layouts/PublicLayout';
import { InternalLayout } from './layouts/InternalLayout';
import { PublicPortalView } from './views/public/PublicPortalView';
import { LoginView } from './views/auth/LoginView';
import { ProfileView } from './views/auth/ProfileView';
import { DashboardView } from './views/dashboard/DashboardView';
import { SystemAdminView } from './views/system/SystemAdminView';
import { TemplatesView } from './views/system/TemplatesView';
import { CatalogView } from './views/catalog/CatalogView';
import { EquipmentView } from './views/equipment/EquipmentView';
import { MaintenanceView } from './views/maintenance/MaintenanceView';
import { KnowledgeBaseView } from './views/knowledge/KnowledgeBaseView';
import { InventoryView } from './views/inventory/InventoryView';
import { ReportsView } from './views/reports/ReportsView';

export const App: React.FC = () => {
  return (
    <Routes>
      {/* 1. Vùng Công khai (Tra cứu Thiết bị) */}
      <Route element={<PublicLayout />}>
        <Route path="/public" element={<PublicPortalView />} />
      </Route>

      {/* 2. Đăng nhập Vùng Nội bộ */}
      <Route path="/login" element={<LoginView />} />

      {/* 3. Vùng Nội bộ (Yêu cầu JWT & Phân quyền RBAC) */}
      <Route element={<InternalLayout />}>
        <Route path="/dashboard" element={<DashboardView />} />
        <Route path="/profile" element={<ProfileView />} />
        <Route path="/system" element={<SystemAdminView />} />
        <Route path="/templates" element={<TemplatesView />} />
        <Route path="/catalog" element={<CatalogView />} />
        <Route path="/equipment" element={<EquipmentView />} />
        <Route path="/maintenance" element={<MaintenanceView />} />
        <Route path="/knowledge" element={<KnowledgeBaseView />} />
        <Route path="/inventory" element={<InventoryView />} />
        <Route path="/reports" element={<ReportsView />} />
      </Route>

      {/* Fallback */}
      <Route path="/" element={<Navigate to="/public" replace />} />
      <Route path="*" element={<Navigate to="/public" replace />} />
    </Routes>
  );
};
