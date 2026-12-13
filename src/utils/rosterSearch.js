import { getDelegateState } from "./attendance";
import { countryAliases, shortCountryName } from "./speakersQueue";

function normalize(value) {
  return String(value ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
}

export function filterRoster(delegates, query, status) {
  const search = normalize(query);
  return delegates.filter((delegate) => {
    if (status !== "all" && getDelegateState(delegate) !== status) return false;
    if (!search) return true;
    return [delegate.countryDisplay, delegate.country, delegate.countryCode, shortCountryName(delegate),
      ...countryAliases(delegate), delegate.delegate, delegate.school]
      .some((field) => normalize(field).includes(search));
  });
}
