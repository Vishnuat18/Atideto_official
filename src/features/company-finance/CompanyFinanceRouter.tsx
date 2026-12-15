import React, { useState } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { CompanyFinanceLayout } from './components/CompanyFinanceLayout';
import { QuickAddExpenseSheet } from './components/QuickAddExpenseSheet';
import { RecordPaymentSheet } from './components/RecordPaymentSheet';
import { useFinanceCrossTabSync } from './hooks/useFinanceQueries';
import { BatchStudentsPage } from './pages/BatchStudentsPage';
import { ExpensesPage } from './pages/ExpensesPage';
import { FinanceOverviewPage } from './pages/FinanceOverviewPage';
import { InternshipBatchesPage } from './pages/InternshipBatchesPage';
import type { CompanyExpenseDto } from './types/finance';

export default function CompanyFinanceRouter() {
  useFinanceCrossTabSync();

  const [addExpenseOpen, setAddExpenseOpen] = useState(false);
  const [editExpenseTarget, setEditExpenseTarget] = useState<CompanyExpenseDto | null>(null);
  const [quickPayOpen, setQuickPayOpen] = useState(false);

  return (
    <CompanyFinanceLayout
      onQuickAddExpense={() => {
        setEditExpenseTarget(null);
        setAddExpenseOpen(true);
      }}
      onQuickRecordPayment={() => setQuickPayOpen(true)}
    >
      {({ meta, onQuickAddExpense, onQuickRecordPayment, onRequireSignIn }) => (
        <>
          <Routes>
            <Route index element={<Navigate to="overview" replace />} />
            <Route
              path="overview"
              element={
                <FinanceOverviewPage
                  meta={meta}
                  onQuickAddExpense={onQuickAddExpense}
                  onQuickRecordPayment={onQuickRecordPayment}
                />
              }
            />
            <Route
              path="internships"
              element={
                <InternshipBatchesPage
                  meta={meta}
                  onRequireSignIn={onRequireSignIn}
                />
              }
            />
            <Route
              path="internships/:batchId"
              element={
                <BatchStudentsPage
                  meta={meta}
                  onRequireSignIn={onRequireSignIn}
                />
              }
            />
            <Route
              path="expenses"
              element={
                <ExpensesPage
                  meta={meta}
                  onQuickAddExpense={onQuickAddExpense}
                  onEditExpense={(exp) => {
                    setEditExpenseTarget(exp);
                    setAddExpenseOpen(true);
                  }}
                  onRequireSignIn={onRequireSignIn}
                />
              }
            />
            <Route path="*" element={<Navigate to="overview" replace />} />
          </Routes>

          <QuickAddExpenseSheet
            open={addExpenseOpen}
            onClose={() => {
              setAddExpenseOpen(false);
              setEditExpenseTarget(null);
            }}
            actor={{
              memberId: meta?.actor?.memberId || null,
              email: meta?.actor?.email || '',
              name: meta?.actor?.name || 'Member',
            }}
            permissions={meta?.permissions}
            members={meta?.members || []}
            categories={meta?.categories || []}
            editExpense={editExpenseTarget}
            onRequireSignIn={onRequireSignIn}
          />

          <RecordPaymentSheet
            open={quickPayOpen}
            onClose={() => setQuickPayOpen(false)}
            student={null}
            onRequireSignIn={onRequireSignIn}
          />
        </>
      )}
    </CompanyFinanceLayout>
  );
}
