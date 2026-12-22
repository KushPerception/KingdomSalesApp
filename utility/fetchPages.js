// Loads pages 1..count for a background refresh. requestPage(page, done, setLoading)
// is one of the callback style list requests. Resolves to null if any page
// fails, so the screen keeps what it already shows.
const fetchPages = async (requestPage, count) => {
  let data = [];
  let last = null;
  let pages = 0;
  while (pages < count) {
    const response = await new Promise(resolve => {
      let result = null;
      requestPage(
        pages + 1,
        json => {
          result = json;
        },
        loading => {
          if (!loading) {
            resolve(result);
          }
        },
      );
    });
    if (!Array.isArray(response?.data)) {
      return null;
    }
    pages += 1;
    data = data.concat(response.data);
    last = response.pagination;
    if (last?.next_page_url === null) {
      break;
    }
  }
  return {
    data,
    pages,
    nextPageUrl: last?.next_page_url,
    total: last?.total,
  };
};

export default fetchPages;
