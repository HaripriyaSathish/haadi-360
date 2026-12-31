// Same rules as backend/src/validate.php. The server always checks again.
/** m: the messages, saved in the admin panel under "Form buttons & messages". */
export function makeRules(m) {
  const say = (key, number) => m[key].replace('{number}', number)
  // empty: the message for an empty field; without it the field is optional
  const text = (min, max, empty = '') => (v) => (!v ? empty : v.length < min ? say('too_short', min) : v.length > max ? say('too_long', max) : '')
  const has = (pattern, key, rule) => (v) => rule(v) || (v && !pattern.test(v) ? m[key] : '')
  const mobile = (v) => /^(?:(?:\+91)?[6-9]\d{9}|\+(?!91)[1-9]\d{9,14})$/.test(v) && !/(\d)\1{9}$/.test(v)
  return {
    name: (v) => (!v ? m.name_empty : !/^[\p{L}\p{M}]+(?: [\p{L}\p{M}]+)*$/u.test(v) ? m.name_letters : v.replaceAll(' ', '').length < 3 ? m.name_short : v.length > 80 ? say('too_long', 80) : ''),
    email: (v) => (!v ? m.email_empty : !/^[^\s@,;<>()]+@([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i.test(v) || /^\.|\.\.|\.@/.test(v) || v.length > 190 ? m.email_wrong : ''),
    mobile: (v) => (!v ? m.mobile_empty : !mobile(v.replace(/[\s()-]/g, '')) ? m.mobile_wrong : ''),
    location: (v) => (v && !/^[\p{L}\p{M}][\p{L}\p{M} ,.'-]*$/u.test(v) ? m.location_wrong : text(2, 120)(v)),
    experience: (v) => (v && !(/^\d{1,2}(\.\d)?$/.test(v) && +v <= 60) ? m.experience_wrong : ''),
    text,
    words: (min, max, empty) => has(/\p{L}/u, 'words', text(min, max, empty)),
    organization: has(/[\p{L}\p{N}]/u, 'organization_wrong', text(2, 120)),
    choice: (message) => (v) => (v ? '' : message),
    resume: (f) => (!f ? '' : !/\.(pdf|docx?)$/i.test(f.name) ? m.file_type : !f.size ? m.file_empty : f.size > 5 * 1024 * 1024 ? m.file_big : ''),
  }
}
export function validateAll(schema, values) {
  const errors = {}
  for (const [k, rule] of Object.entries(schema)) {
    const v = values[k]
    const m = rule(typeof v === 'string' ? v.trim() : v)
    if (m) errors[k] = m
  }
  return errors
}
