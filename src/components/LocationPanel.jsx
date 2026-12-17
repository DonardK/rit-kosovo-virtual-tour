export default function LocationPanel({ node, index, total, visited }) {
  const pct = Math.round((visited / total) * 100);
  return (
    <section className="location glass" key={node.id}>
      <div className="loc-meta">
        <span className="loc-zone">{node.zone}</span>
        <span className="loc-step">
          {String(index + 1).padStart(2, '0')}
          <em> / {String(total).padStart(2, '0')}</em>
        </span>
      </div>
      <h2 className="loc-name">{node.name}</h2>
      <p className="loc-intro">{node.intro}</p>
      <div className="progress" aria-label={`${visited} of ${total} locations explored`}>
        <div className="progress-head">
          <span>Explored</span>
          <span>
            {visited} of {total} · {pct}%
          </span>
        </div>
        <div className="progress-track">
          <div className="progress-fill" style={{ width: `${pct}%` }} />
          {Array.from({ length: total - 1 }, (_, i) => (
            <i key={i} style={{ left: `${((i + 1) / total) * 100}%` }} />
          ))}
        </div>
      </div>
    </section>
  );
}
