import React from 'react';

function PlaceholderPage({ title }) {
  return (
    <section className="page">
      <header className="page-header">
        <div>
          <span>{title}</span>
          <h1>{title}</h1>
        </div>
      </header>

      <section className="workspace-panel">
        <h2>Module shell ready</h2>
        <p>This page is ready for its next build phase.</p>
      </section>
    </section>
  );
}

export default PlaceholderPage;
