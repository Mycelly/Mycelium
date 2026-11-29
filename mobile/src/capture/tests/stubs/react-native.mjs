// Minimal react-native for node tests: records what was shared.
export const shared = [];
export const Share = { share: async (content) => { shared.push(content); return { action: 'sharedAction' }; } };
export const Alert = { alert() {} };
