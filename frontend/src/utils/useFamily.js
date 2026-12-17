import { useCallback, useContext, useEffect, useState } from 'react';
import axios from 'axios';
import { AppContext } from '../Context/AppContext';

export const RELATIONS = { child: 'Child', parent: 'Parent', spouse: 'Husband or wife', sibling: 'Brother or sister', other: 'Other' };

/** The people this account books for. `family` is null until it has loaded. */
const useFamily = () => {
  const { backendUrl, token } = useContext(AppContext);
  const [family, setFamily] = useState(null);
  const [failed, setFailed] = useState(false);

  const request = useCallback(
    (method, path = '', data) =>
      axios({ method, url: `${backendUrl}/api/user/family${path}`, data, headers: { Authorization: `Bearer ${token}` } }).then((response) => response.data),
    [backendUrl, token]
  );
  const load = useCallback(
    () =>
      request('get')
        .then((data) => {
          setFamily(data.family);
          setFailed(false);
        })
        .catch(() => setFailed(true)),
    [request]
  );
  useEffect(() => {
    if (token) load();
  }, [load, token]);

  return { family, failed, load, request };
};

export default useFamily;
