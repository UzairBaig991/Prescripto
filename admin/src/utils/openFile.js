import { toast } from 'react-toastify';

/** Show a private file in a new tab. `load` fetches it as a blob. */
const openFile = async (load) => {
  // Opened before the download starts, or the browser treats it as a pop-up.
  const tab = window.open('', '_blank');
  try {
    const url = URL.createObjectURL(await load());
    if (tab) tab.location = url;
    else window.location.assign(url);
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch {
    tab?.close();
    toast.error('This file could not be opened.');
  }
};

export default openFile;
