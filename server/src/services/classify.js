export function classifyReply(text = '') {
  const value = text.toLowerCase();
  if (/out of office|automatic reply|auto.?reply|on vacation|away from the office/.test(value)) return 'OOO_AUTOMATED';
  if (/interested|sounds good|let.s talk|schedule|book a call|tell me more|yes,? please/.test(value)) return 'INTERESTED';
  if (/not interested|no thank|unsubscribe|remove me|not a fit/.test(value)) return 'NOT_INTERESTED';
  return 'OTHER';
}
export function renderTemplate(template, prospect) {
  return template.replace(/{{\s*(firstName|lastName|email|company|title)\s*}}/g, (_, key) => prospect[key] || '');
}
