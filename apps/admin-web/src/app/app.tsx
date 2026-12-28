// Uncomment this line to use CSS modules
// import styles from './app.module.css';
import NxWelcome from './nx-welcome';
import { NotificationBell } from '@clm/notification-ui';

import { Route, Routes, Link } from 'react-router-dom';

const apiBaseUrl =
  import.meta.env.VITE_ADMIN_API_URL ?? 'http://localhost:3001';

export function App() {
  return (
    <div>
      <div className="flex items-center justify-end gap-2 p-2">
        <NotificationBell variant="admin" apiBaseUrl={apiBaseUrl} />
      </div>
      <NxWelcome title="@clm/admin-web" />

      {/* START: routes */}
      {/* These routes and navigation have been generated for you */}
      {/* Feel free to move and update them to fit your needs */}
      <br />
      <hr />
      <br />
      <div role="navigation">
        <ul>
          <li>
            <Link to="/">Home</Link>
          </li>
          <li>
            <Link to="/page-2">Page 2</Link>
          </li>
        </ul>
      </div>
      <Routes>
        <Route
          path="/"
          element={
            <div>
              This is the generated root route.{' '}
              <Link to="/page-2">Click here for page 2.</Link>
            </div>
          }
        />
        <Route
          path="/page-2"
          element={
            <div>
              <Link to="/">Click here to go back to root page.</Link>
            </div>
          }
        />
      </Routes>
      {/* END: routes */}
    </div>
  );
}

export default App;
