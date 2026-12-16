import { lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout } from './components/AppLayout';
import { AppStoreProvider } from './store/AppStore';
import { ErrorBoundary } from './ErrorBoundary';

const DashboardPage = lazy(() =>
  import('./pages/DashboardPage').then((module) => ({ default: module.DashboardPage })),
);
const MatchesPage = lazy(() =>
  import('./pages/MatchesPage').then((module) => ({ default: module.MatchesPage })),
);
const NewMatchPage = lazy(() =>
  import('./pages/NewMatchPage').then((module) => ({ default: module.NewMatchPage })),
);
const EditMatchPage = lazy(() =>
  import('./pages/EditMatchPage').then((module) => ({ default: module.EditMatchPage })),
);
const MatchDetailPage = lazy(() =>
  import('./pages/MatchDetailPage').then((module) => ({ default: module.MatchDetailPage })),
);
const VenuesPage = lazy(() =>
  import('./pages/VenuesPage').then((module) => ({ default: module.VenuesPage })),
);
const VenueDetailPage = lazy(() =>
  import('./pages/VenueDetailPage').then((module) => ({ default: module.VenueDetailPage })),
);
const TimelinePage = lazy(() =>
  import('./pages/TimelinePage').then((module) => ({ default: module.TimelinePage })),
);
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((module) => ({ default: module.SettingsPage })),
);
const TeamsPage = lazy(() =>
  import('./pages/TeamsPage').then((module) => ({ default: module.TeamsPage })),
);
const NotFoundPage = lazy(() =>
  import('./pages/NotFoundPage').then((module) => ({ default: module.NotFoundPage })),
);

const basePath = import.meta.env.BASE_URL || '/';
const routerBasename = basePath === '/' ? undefined : basePath.replace(/\/$/, '');

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter basename={routerBasename}>
        <AppStoreProvider>
          <Routes>
            <Route element={<AppLayout />}>
              <Route path="/" element={<DashboardPage />} />
              <Route path="/matches" element={<MatchesPage />} />
              <Route path="/matches/new" element={<NewMatchPage />} />
              <Route path="/matches/:matchId/edit" element={<EditMatchPage />} />
              <Route path="/matches/:matchId" element={<MatchDetailPage />} />
              <Route path="/venues" element={<VenuesPage />} />
              <Route path="/venues/:venueId" element={<VenueDetailPage />} />
              <Route path="/timeline" element={<TimelinePage />} />
              <Route path="/teams" element={<TeamsPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="/stats" element={<Navigate to="/#stats" replace />} />
              <Route path="*" element={<NotFoundPage />} />
            </Route>
          </Routes>
        </AppStoreProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
