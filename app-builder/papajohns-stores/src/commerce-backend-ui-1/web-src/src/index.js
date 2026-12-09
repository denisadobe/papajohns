import 'core-js/stable';
import 'regenerator-runtime/runtime';
import { createRoot } from 'react-dom/client';
import Runtime, { init } from '@adobe/exc-app';
import App from './components/App';
import './index.css';

window.React = require('react');

function renderApp(runtime, ims) {
  createRoot(document.getElementById('root')).render(<App runtime={runtime} ims={ims} />);
}

function bootstrapInExcShell() {
  const runtime = Runtime();
  runtime.on('ready', ({ imsOrg, imsToken, imsProfile }) => {
    runtime.done();
    renderApp(runtime, { profile: imsProfile, org: imsOrg, token: imsToken });
  });
  runtime.solution = { icon: 'AdobeExperienceCloud', title: "Pizzerías Papa John's", shortTitle: 'PJ' };
  runtime.title = "Pizzerías Papa John's";
}

try {
  // inside the Commerce admin (Experience Cloud shell / iframe)
  require('./exc-runtime');
  init(bootstrapInExcShell);
} catch (e) {
  // standalone: the IMS token comes from the Admin UI SDK shared context (see MainPage)
  renderApp({ on: () => {} }, {});
}
