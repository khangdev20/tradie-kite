// Keep the shared source as plain text. React renders the supported formatting.
module.exports = function markdown(source) {
  return `export default ${JSON.stringify(source)};`;
};
