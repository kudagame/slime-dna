// clanLineage.js — 家譜與標題畫面共用的族人資料來源
export function getFamilyMembers(state) {
  return Array.isArray(state?.members) ? state.members : [];
}

export function isFamilyMemberAlive(m) {
  // 存檔遷移會把未定義的 alive 視為存活
  return Boolean(m && (m.alive === undefined ? true : m.alive));
}

export function getDeceasedFamilyMembers(state) {
  return getFamilyMembers(state).filter(m => m && typeof m === "object" && !isFamilyMemberAlive(m));
}
