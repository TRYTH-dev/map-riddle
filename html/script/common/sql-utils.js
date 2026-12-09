// クイズ画面・スタンプ帳で共通利用する SQL パースヘルパー（挙動不変）
function stripSqlComments(sql) {
  return String(sql || "").replace(/--.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");
}

function extractSqlValueRows(valuesClause) {
  return String(valuesClause || "").match(/\((?:[^()'"]|'[^']*'|"[^"]*")*\)/g) || [];
}

function splitSqlValues(str) {
  return (str.match(/(['"])(?:\\.|''|""|(?!\1)[\s\S])*\1|[^,\s][^,]*/g) || []).map(v => {
    v = v.trim();
    if ((v.startsWith("'") && v.endsWith("'")) || (v.startsWith('"') && v.endsWith('"'))) {
      const quote = v[0];
      return v.slice(1, -1).replace(new RegExp(quote + quote, "g"), quote);
    }
    return v === "NULL" ? null : v;
  });
}
