/** Facts for search engines. "<" is escaped so no text from the studio can end the script early. */
export const StructuredData = ({ data }: { data: object }) => <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />;
