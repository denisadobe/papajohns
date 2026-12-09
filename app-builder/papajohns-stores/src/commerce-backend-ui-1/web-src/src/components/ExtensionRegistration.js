import { useEffect } from 'react';
import { register } from '@adobe/uix-guest';
import { extensionId } from './Constants';
import StoresPage from './StoresPage';

export default function ExtensionRegistration({ runtime, ims }) {
  useEffect(() => {
    register({ id: extensionId, methods: {} });
  }, []);
  return <StoresPage runtime={runtime} ims={ims} />;
}
