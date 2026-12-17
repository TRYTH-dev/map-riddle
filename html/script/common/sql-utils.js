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

function extractSqlInsertRows(sql) {
  const cleanSql = stripSqlComments(sql);
  const rows = [];

  // パターン1: INSERT [IGNORE] INTO ... VALUES (...), (...)
  const valuesRegex = /INSERT\s+(?:IGNORE\s+)?INTO\s+[`"]?\w*[`"]?[\s\S]*?VALUES\s*([\s\S]*?)(?:ON\s+DUPLICATE|;)/gi;
  let vMatch;
  while ((vMatch = valuesRegex.exec(cleanSql)) !== null) {
    const rowMatches = extractSqlValueRows(vMatch[1]);
    for (const rowStr of rowMatches) {
      rows.push(splitSqlValues(rowStr.slice(1, -1)));
    }
  }

  // パターン2: INSERT [IGNORE] INTO ... SELECT ... WHERE NOT EXISTS
  const selectRegex = /INSERT\s+(?:IGNORE\s+)?INTO\s+[`"]?\w*[`"]?[\s\S]*?SELECT\s+([\s\S]*?)\s+WHERE\s+NOT\s+EXISTS[\s\S]*?;/gi;
  let sMatch;
  while ((sMatch = selectRegex.exec(cleanSql)) !== null) {
    rows.push(splitSqlValues(sMatch[1]));
  }

  return rows;
}

function parseBadgeSqlRow(cols) {
  // 4列目に .png や / が含まれる場合は画像パス形式: (id, spot_name, file_name, image_path)
  const col3 = cols[3] || "";
  const isImagePath = /\.(png|jpg|jpeg|webp|gif|svg)$/i.test(col3) || col3.includes("/");

  if (isImagePath) {
    return {
      id: Number(cols[0]),
      name: cols[1] || "",
      fileName: cols[2] || "",
      imagePath: col3, // 例: "assets/badges/spot_01.png"
      description: "",
      icon: "🏅"
    };
  }
  return {
    id: Number(cols[0]),
    name: cols[1] || "",
    fileName: "",
    imagePath: "",
    description: cols[2] || "",
    icon: col3 || "🏅"
  };
}
