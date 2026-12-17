const REWARDS_KEY = 'freeflow_citizen_rewards_v1';

export interface CitizenWalletState {
  points: number;
  verifiedReports: number;
}

const listeners = new Set<() => void>();

export function getCitizenWallet(): CitizenWalletState {
  try {
    const raw = localStorage.getItem(REWARDS_KEY);
    if (!raw) return { points: 125, verifiedReports: 5 };
    return JSON.parse(raw) as CitizenWalletState;
  } catch {
    return { points: 125, verifiedReports: 5 };
  }
}

export function awardCitizenPoints(pointsToAdd: number): CitizenWalletState {
  const current = getCitizenWallet();
  const next: CitizenWalletState = {
    points: current.points + pointsToAdd,
    verifiedReports: current.verifiedReports + 1,
  };
  try {
    localStorage.setItem(REWARDS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota issues
  }
  listeners.forEach((fn) => fn());
  return next;
}

export function subscribeCitizenWallet(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
