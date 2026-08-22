export default function Table({ columns, rows, emptyMessage = 'No records yet.' }) {
  if (!rows?.length) {
    return <p className="text-sm text-muted py-8 text-center">{emptyMessage}</p>
  }

  return (
    <div className="overflow-x-auto -mx-2">
      <table className="w-full text-sm text-left border-separate [border-spacing:0_0.4rem]">
        <thead>
          <tr>
            {columns.map((col) => (
              <th key={col.key} className="py-2 px-4 font-semibold text-muted text-xs uppercase tracking-wide">
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={row.id ?? i} className="group">
              {columns.map((col, ci) => (
                <td
                  key={col.key}
                  className={`py-3 px-4 bg-cream-deep/60 group-hover:bg-cream-deep transition ${
                    ci === 0 ? 'rounded-l-2xl' : ''
                  } ${ci === columns.length - 1 ? 'rounded-r-2xl' : ''}`}
                >
                  {col.render ? col.render(row) : row[col.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
