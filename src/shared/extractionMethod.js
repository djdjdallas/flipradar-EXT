// Maps the extension's internal extraction source to the values the backend's
// deals.extraction_method column documents: graphql / ai / dom / meta.
//
// The extension also produces 'vision' and 'document_title'. Sending those
// risks a database constraint failure, which the API reports as a 500 and the
// extension would then treat as "could not save". Unknown values become null
// (the column is optional) rather than being sent through.

const API_EXTRACTION_METHODS = {
  graphql: 'graphql',
  ai: 'ai',
  vision: 'ai',            // AI extraction from a screenshot
  dom: 'dom',
  document_title: 'meta'   // title/price read from page metadata
};

/**
 * @param {string|null|undefined} source - Internal source, e.g. 'document_title'
 * @returns {'graphql'|'ai'|'dom'|'meta'|null}
 */
export function toApiExtractionMethod(source) {
  return Object.prototype.hasOwnProperty.call(API_EXTRACTION_METHODS, source)
    ? API_EXTRACTION_METHODS[source]
    : null;
}
