import { useAtom } from "jotai";
import { atomWithStorage, createJSONStorage } from "jotai/utils";

type ContributeFormState = { pageTitle: string; content: string };

const storageKey = "contributeFormState";
const storage = createJSONStorage<ContributeFormState[]>();
const contributeFormStateAtom = atomWithStorage(storageKey, [], storage);

// The edit sheet may mount long after this module was loaded. Read the
// current stored draft before react-hook-form initializes its default values.
function getLatestState(fallback: ContributeFormState[]) {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      return storage.getItem(storageKey, []);
    }
  } catch {
    // Keep in-memory drafts when browser storage is unavailable.
  }
  return fallback;
}

export function useContributeFormState() {
  const [contributeFormState, setContributeFormState] = useAtom(contributeFormStateAtom);

  const saveContributeFormState = (pageTitle: string, content: string) => {
    if (!pageTitle) return;

    setContributeFormState((previous) => {
      const latest = getLatestState(previous);
      const existingIndex = latest.findIndex((cfs) => cfs.pageTitle === pageTitle);
      if (existingIndex !== -1) {
        return latest.map((cfs, index) => (index === existingIndex ? { ...cfs, content } : cfs));
      }
      return [...latest, { pageTitle, content }];
    });
  };

  const getContributeContent = (pageTitle: string) => {
    return getLatestState(contributeFormState).find((cfs) => cfs.pageTitle === pageTitle)?.content ?? "";
  };

  const deleteContributeFormState = (pageTitle: string) => {
    setContributeFormState((previous) => getLatestState(previous).filter((cfs) => cfs.pageTitle !== pageTitle));
  };

  return { saveContributeFormState, getContributeContent,deleteContributeFormState };
}
