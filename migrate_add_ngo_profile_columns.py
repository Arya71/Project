# migrate_add_ngo_profile_columns.py
import sqlite3

DB = "ngo_dashboard.db"
COLUMNS = [
    ("area", "TEXT"),
    ("country", "TEXT"),
    ("latitude", "REAL"),
    ("longitude", "REAL"),
    ("contact_phone", "TEXT"),
    ("website", "TEXT"),
    ("address", "TEXT"),
    ("description", "TEXT")
]

def table_has_column(conn, table, column):
    c = conn.cursor()
    c.execute(f"PRAGMA table_info({table})")
    cols = [r[1] for r in c.fetchall()]
    return column in cols

def main():
    conn = sqlite3.connect(DB)
    cur = conn.cursor()
    for col, typ in COLUMNS:
        if not table_has_column(conn, "ngos", col):
            print(f"Adding column {col}")
            cur.execute(f"ALTER TABLE ngos ADD COLUMN {col} {typ}")
        else:
            print(f"Column {col} already exists, skipping")
    conn.commit()
    conn.close()
    print("Migration complete.")

if __name__ == "__main__":
    main()
