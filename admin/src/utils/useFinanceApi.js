import { useContext, useMemo } from 'react';
import axios from 'axios';
import { AdminContext } from '../context/AdminContext';

/** Small client for /api/finance. Every call resolves to data or throws an Error with a readable message. */
const useFinanceApi = () => {
  const { aToken, backendUrl } = useContext(AdminContext);

  return useMemo(() => {
    const request = async (method, path, data, options = {}) => {
      try {
        const response = await axios({
          method,
          url: `${backendUrl}/api/finance${path}`,
          data,
          headers: { atoken: aToken },
          ...options,
        });
        return response.data;
      } catch (error) {
        throw new Error(error.response?.data?.message || 'The server could not be reached. Please try again.');
      }
    };
    return {
      get: (path, params) => request('get', path, undefined, { params }),
      post: (path, data = {}) => request('post', path, data),
      put: (path, data) => request('put', path, data),
      patch: (path, data) => request('patch', path, data),
      blob: (path) => request('get', path, undefined, { responseType: 'blob' }),
    };
  }, [aToken, backendUrl]);
};

export default useFinanceApi;
