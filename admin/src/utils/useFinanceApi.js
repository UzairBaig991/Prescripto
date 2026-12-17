import { useContext, useMemo } from 'react';
import axios from 'axios';
import { AdminContext } from '../context/AdminContext';
import { DoctorContext } from '../context/DoctorContext';

/** A small API client. Every call resolves to data or throws an Error with a readable message. */
const createApi = (baseUrl, headers) => {
  const request = async (method, path, data, options = {}) => {
    try {
      const response = await axios({ method, url: `${baseUrl}${path}`, data, headers, ...options });
      return response.data;
    } catch (error) {
      const failure = new Error(error.response?.data?.message || 'The server could not be reached. Please try again.');
      failure.data = error.response?.data;
      throw failure;
    }
  };
  return {
    get: (path, params) => request('get', path, undefined, { params }),
    post: (path, data = {}) => request('post', path, data),
    put: (path, data) => request('put', path, data),
    patch: (path, data) => request('patch', path, data),
    remove: (path) => request('delete', path),
    blob: (path) => request('get', path, undefined, { responseType: 'blob' }),
  };
};

/** Signed in as the admin or a staff member. `area` is the first part of the address: finance, frontdesk or admin. */
export const useStaffApi = (area) => {
  const { aToken, backendUrl } = useContext(AdminContext);
  return useMemo(() => createApi(`${backendUrl}/api/${area}`, { atoken: aToken }), [aToken, area, backendUrl]);
};

export const useDoctorApi = () => {
  const { dToken, backendUrl } = useContext(DoctorContext);
  return useMemo(() => createApi(`${backendUrl}/api/doctor`, { dtoken: dToken }), [backendUrl, dToken]);
};

/** Sign-in security works for every portal, so it uses whichever session is open. */
export const useSecurityApi = () => {
  const { aToken, backendUrl } = useContext(AdminContext);
  const { dToken } = useContext(DoctorContext);
  return useMemo(() => createApi(`${backendUrl}/api/security`, aToken ? { atoken: aToken } : { dtoken: dToken }), [aToken, backendUrl, dToken]);
};

const useFinanceApi = () => useStaffApi('finance');

export default useFinanceApi;
