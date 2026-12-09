import React from 'react';
import { Provider, lightTheme } from '@adobe/react-spectrum';
import { ErrorBoundary } from 'react-error-boundary';
import { Route, Routes, HashRouter } from 'react-router-dom';
import ExtensionRegistration from './ExtensionRegistration';

function Fallback({ error }) {
  return (
    <div style={{ padding: 24 }}>
      <h1>Algo salió mal</h1>
      <pre>{error.message}</pre>
    </div>
  );
}

export default function App({ runtime, ims }) {
  return (
    <ErrorBoundary FallbackComponent={Fallback}>
      <HashRouter>
        <Provider theme={lightTheme} colorScheme="light" locale="es-CL">
          <Routes>
            <Route index element={<ExtensionRegistration runtime={runtime} ims={ims} />} />
          </Routes>
        </Provider>
      </HashRouter>
    </ErrorBoundary>
  );
}
