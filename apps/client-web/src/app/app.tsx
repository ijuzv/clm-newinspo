// Uncomment this line to use CSS modules
// import styles from './app.module.css';
import NxWelcome from './nx-welcome.js';
import { NotificationBell } from '@clm/notification-ui';

const apiBaseUrl = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

export function App() {
  return (
    <div>
      <div className="flex items-center justify-end gap-2 p-2">
        <NotificationBell variant="client" apiBaseUrl={apiBaseUrl} />
      </div>
      <NxWelcome title="@clm/client-web" />
    </div>
  );
}

export default App;
