import { useEffect, useState } from 'react';
import { toast } from 'react-toastify';

/**
 * One page of a list that is searched and filtered on the server.
 * Changing a filter goes back to page one; typing waits for a short pause.
 */
const usePagedList = (api, path, key, filters) => {
  const wanted = JSON.stringify(filters);
  const [query, setQuery] = useState({ filters: wanted, page: 1 });
  const [result, setResult] = useState({ items: [], page: 1, pages: 1, total: 0 });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const timer = setTimeout(
      () => setQuery((current) => (current.filters === wanted ? current : { filters: wanted, page: 1 })),
      250
    );
    return () => clearTimeout(timer);
  }, [wanted]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .get(path, { ...JSON.parse(query.filters), page: query.page })
      .then((data) => {
        if (active) setResult({ items: data[key], page: data.page, pages: data.pages, total: data.total });
      })
      .catch((error) => active && toast.error(error.message))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [api, key, path, query]);

  return {
    ...result,
    loading,
    setItems: (change) => setResult((current) => ({ ...current, items: typeof change === 'function' ? change(current.items) : change })),
    setPage: (page) => setQuery((current) => ({ ...current, page })),
  };
};

export default usePagedList;
