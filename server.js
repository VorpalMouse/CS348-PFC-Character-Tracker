const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const app = express();
const PORT = process.env.PORT || 6767;

app.listen(PORT, () => {
    console.log(`Server is running at http://localhost:${PORT}`);
});

app.use(express.urlencoded({ extended: true }));
app.use(express.json());

const ALLOWED_BACKGROUNDS = ["Warrior", "Nomad", "Mage", "Priest", "Rogue", "Psion"];
const CHR_REGEX = /^CHR\d{3}$/; // Must start with CHR and have exactly 3 digits

// Initialize SQLite Database
const db = new sqlite3.Database('./ttrpg.db', (err) => {
    if (err) {
        console.error('Error opening database', err.message);
    } else {
        console.log('Connected to the SQLite database.');
        db.run('PRAGMA foreign_keys = ON', (pragmaErr) => {
            if (pragmaErr) {
                console.error('Failed to enable foreign keys:', pragmaErr.message);
            }
            initDatabase();
        });
    }
});

function initDatabase() {
    db.serialize(() => {
        db.run(`CREATE TABLE IF NOT EXISTS characters (
            chr_number TEXT PRIMARY KEY,
            name TEXT,
            player_name TEXT,
            backstory TEXT,
            background TEXT,
            subbackground TEXT,
            race_species TEXT,
            rate_50_bonus TEXT
        )`);

        db.run(`CREATE TABLE IF NOT EXISTS perks (
            perk_id INTEGER PRIMARY KEY AUTOINCREMENT,
            chr_number TEXT,
            perk_name TEXT,
            source TEXT,
            FOREIGN KEY(chr_number) REFERENCES characters(chr_number) ON DELETE CASCADE
        )`);

        db.run(`CREATE TABLE IF NOT EXISTS attunes (
            attune_id INTEGER PRIMARY KEY AUTOINCREMENT,
            chr_number TEXT,
            attune_name TEXT,
            source TEXT,
            FOREIGN KEY(chr_number) REFERENCES characters(chr_number) ON DELETE CASCADE
        )`);

        db.run(`CREATE TABLE IF NOT EXISTS creature_abilities (
            ability_id INTEGER PRIMARY KEY AUTOINCREMENT,
            chr_number TEXT,
            ability_name TEXT,
            source TEXT,
            FOREIGN KEY(chr_number) REFERENCES characters(chr_number) ON DELETE CASCADE
        )`);

        db.run(`CREATE TABLE IF NOT EXISTS items (
            item_id INTEGER PRIMARY KEY AUTOINCREMENT,
            chr_number TEXT,
            item_name TEXT,
            FOREIGN KEY(chr_number) REFERENCES characters(chr_number) ON DELETE CASCADE
        )`);

        db.run(`CREATE TABLE IF NOT EXISTS campaigns (
            campaign_id INTEGER PRIMARY KEY AUTOINCREMENT,
            campaign_name TEXT,
            hook_synopsis TEXT,
            format_type TEXT,
            duration_type TEXT,
            timing_details TEXT
        )`);

        db.run(`CREATE TABLE IF NOT EXISTS character_campaigns (
            chr_number TEXT,
            campaign_id INTEGER,
            PRIMARY KEY(chr_number, campaign_id),
            FOREIGN KEY(chr_number) REFERENCES characters(chr_number) ON DELETE CASCADE,
            FOREIGN KEY(campaign_id) REFERENCES campaigns(campaign_id) ON DELETE CASCADE
        )`);

        // Indexes supporting report filters, character detail lookups, and campaign joins
        db.run(`CREATE INDEX IF NOT EXISTS idx_characters_background ON characters(background)`);
        db.run(`CREATE INDEX IF NOT EXISTS idx_characters_subbackground ON characters(subbackground)`);
        db.run(`CREATE INDEX IF NOT EXISTS idx_characters_race_species ON characters(race_species)`);
        db.run(`CREATE INDEX IF NOT EXISTS idx_characters_player_name ON characters(player_name)`);
        db.run(`CREATE INDEX IF NOT EXISTS idx_perks_chr_number ON perks(chr_number)`);
        db.run(`CREATE INDEX IF NOT EXISTS idx_attunes_chr_number ON attunes(chr_number)`);
        db.run(`CREATE INDEX IF NOT EXISTS idx_abilities_chr_number ON creature_abilities(chr_number)`);
        db.run(`CREATE INDEX IF NOT EXISTS idx_items_chr_number ON items(chr_number)`);
        db.run(`CREATE INDEX IF NOT EXISTS idx_char_campaigns_campaign_id ON character_campaigns(campaign_id)`);

        // Insert Sample Data if empty
        db.get(`SELECT COUNT(*) as count FROM characters`, [], (err, row) => {
            if (err) {
                console.error('Error counting characters:', err.message);
                return;
            }
            if (row && row.count === 0) {
                db.serialize(() => {
                    db.run(`BEGIN TRANSACTION`, (beginErr) => {
                        if (beginErr) console.error('BEGIN error:', beginErr.message);
                    });

                    db.run(`INSERT OR IGNORE INTO characters VALUES ('CHR568', 'Kawakami Princess', 'Kai Suggs', 'Fiesty human-looking girl with long horse ears...', 'Warrior', 'Wolverine', 'Umamusume', 'Appears as a human with a horse tail and horse ears...')`);
                    db.run(`INSERT INTO perks (chr_number, perk_name, source) VALUES ('CHR568', 'Weapon Master: Brawling', 'Starting')`);
                    db.run(`INSERT INTO perks (chr_number, perk_name, source) VALUES ('CHR568', 'Speedster', 'Fall 2025 Item Shop')`);
                    db.run(`INSERT INTO attunes (chr_number, attune_name, source) VALUES ('CHR568', 'Cheetah Burst', 'Starting')`);
                    db.run(`INSERT INTO creature_abilities (chr_number, ability_name, source) VALUES ('CHR568', 'Martial Heritage', 'Race')`);
                    db.run(`INSERT INTO items (chr_number, item_name) VALUES ('CHR568', 'Legendary Ring of Vigor')`);

                    db.run(`INSERT OR IGNORE INTO characters VALUES ('CHR495', 'Ka''wendir', 'Kai Suggs', 'Goofy lil gun guy', 'Warrior', 'Hawk', 'Elf', '')`);
                    db.run(`INSERT INTO perks (chr_number, perk_name, source) VALUES ('CHR495', 'Apprentice', 'Starting')`);
                    db.run(`INSERT INTO items (chr_number, item_name) VALUES ('CHR495', 'Legendary Ring of Vigor')`);

                    db.run(`INSERT OR IGNORE INTO campaigns VALUES (1, 'The Deserted Archives', 'Exploring a vault in Dahabu for the Vix clan.', 'Online', 'Full-Length', 'Summer 2026')`);
                    db.run(`INSERT OR IGNORE INTO campaigns VALUES (2, 'COTSS Crystal in the Sands', 'Newbie campaign exploring a vault in Dahabu.', 'In-Person', 'Full-Length', 'Fall 2026')`);
                    db.run(`INSERT OR IGNORE INTO campaigns VALUES (3, 'Big Run 2', 'Go to splatoon world and help them cull some salmonids.', 'In-Person', 'Oneshot', 'January 7th, 2026')`);

                    db.run(`INSERT OR IGNORE INTO character_campaigns VALUES ('CHR568', 1)`);
                    db.run(`INSERT OR IGNORE INTO character_campaigns VALUES ('CHR568', 2)`);
                    db.run(`INSERT OR IGNORE INTO character_campaigns VALUES ('CHR495', 3)`);

                    db.run(`COMMIT`, (commitErr) => {
                        if (commitErr) {
                            console.error('COMMIT failed, rolling back:', commitErr.message);
                            db.run(`ROLLBACK`);
                        } else {
                            console.log('Sample TTRPG character and campaign data inserted.');
                        }
                    });
                });
            }
        });
    });
}

// HELPER: Common Shared CSS & Navigation Bar
function getHeaderHTML(title) {
    return `
    <!DOCTYPE html>
    <html>
    <head>
        <title>${title}</title>
        <style>
            body { font-family: Arial, sans-serif; margin: 40px; background: #f9f9f9; color: #333; }
            h1, h2 { color: #2c3e50; }
            .nav { margin-bottom: 20px; padding: 12px; background: #e2e8f0; border-radius: 5px; }
            .nav a { margin-right: 15px; font-weight: bold; color: #2b6cb0; text-decoration: none; }
            .nav a:hover { text-decoration: underline; }
            table { width: 100%; border-collapse: collapse; background: white; margin-top: 10px; }
            th, td { border: 1px solid #cbd5e0; padding: 10px; text-align: left; }
            th { background: #edf2f7; }
            a.char-link { color: #2b6cb0; font-weight: bold; text-decoration: none; }
            a.char-link:hover { text-decoration: underline; }
            form { background: white; padding: 20px; border-radius: 5px; max-width: 600px; box-shadow: 0 2px 4px rgba(0,0,0,0.1); margin-bottom: 20px; }
            input, select, textarea { width: 100%; padding: 8px; margin: 5px 0 15px 0; box-sizing: border-box; }
            input[type="checkbox"] { width: auto; margin-right: 5px; }
            button { background: #3182ce; color: white; border: none; padding: 10px 15px; cursor: pointer; border-radius: 4px; }
            button:hover { background: #2b6cb0; }
            .error { background: #fed7d7; color: #c53030; padding: 10px; margin-bottom: 15px; border-radius: 4px; border: 1px solid #feb2b2; }
            .checkbox-group { background: #f7fafc; padding: 10px; border: 1px solid #cbd5e0; border-radius: 4px; margin-bottom: 15px; }
            .stats { background: #edf2f7; padding: 15px; border-radius: 5px; margin-bottom: 20px; }
            .btn { background: #3182ce; color: white; padding: 8px 15px; border-radius: 4px; text-decoration: none; display: inline-block; margin-bottom: 15px; }
            .btn:hover { background: #2b6cb0; }
        </style>
    </head>
    <body>
        <div class="nav">
            <a href="/">Home / Characters</a>
            <a href="/add">Add Character</a>
            <a href="/report">Reports & Stats</a>
            <a href="/campaigns">Manage Campaigns</a>
        </div>`;
}

// HOME / DASHBOARD
app.get('/', (req, res) => {
    db.all(`SELECT * FROM characters`, [], (err, characters) => {
        if (err) return res.status(500).send(err.message);

        let html = getHeaderHTML("TTRPG Tracker - Home") + `
            <h1>TTRPG Character Manager</h1>
            <h2>All Characters</h2>
            <table>
                <tr>
                    <th>CHR #</th>
                    <th>Name</th>
                    <th>Player</th>
                    <th>Background (Subbackground)</th>
                    <th>Race/Species</th>
                    <th>Actions</th>
                </tr>`;
        
        characters.forEach(c => {
            const bgDisplay = c.subbackground ? `${c.background} (${c.subbackground})` : c.background;
            html += `<tr>
                <td><strong>${c.chr_number}</strong></td>
                <td><a class="char-link" href="/character/${c.chr_number}">${c.name}</a></td>
                <td>${c.player_name}</td>
                <td>${bgDisplay}</td>
                <td>${c.race_species}</td>
                <td>
                    <a href="/character/${c.chr_number}">View</a> | 
                    <a href="/edit/${c.chr_number}">Edit</a> | 
                    <a href="/delete/${c.chr_number}" onclick="return confirm('Are you sure?');" style="color: red;">Delete</a>
                </td>
            </tr>`;
        });

        html += `</table></body></html>`;
        res.send(html);
    });
});

// CAMPAIGNS MANAGEMENT: Dashboard / List View
app.get('/campaigns', (req, res) => {
    db.all(`SELECT * FROM campaigns`, [], (err, campaigns) => {
        if (err) return res.status(500).send(err.message);

        let html = getHeaderHTML("Manage Campaigns") + `
            <h1>Campaign Management</h1>
            <a class="btn" href="/campaigns/add">+ Add New Campaign</a>

            <h2>All Campaigns & Oneshots</h2>
            <table>
                <tr>
                    <th>Name</th>
                    <th>Format</th>
                    <th>Duration & Timing</th>
                    <th>Synopsis / Hook</th>
                    <th>Actions</th>
                </tr>`;

        campaigns.forEach(c => {
            html += `<tr>
                <td><strong>${c.campaign_name}</strong></td>
                <td>${c.format_type}</td>
                <td>${c.duration_type} (${c.timing_details})</td>
                <td>${c.hook_synopsis}</td>
                <td>
                    <a href="/campaigns/edit/${c.campaign_id}">Edit</a> | 
                    <a href="/campaigns/delete/${c.campaign_id}" onclick="return confirm('Are you sure you want to delete this campaign?');" style="color: red;">Delete</a>
                </td>
            </tr>`;
        });

        html += `</table></body></html>`;
        res.send(html);
    });
});

// ADD CAMPAIGN FORM
app.get('/campaigns/add', (req, res) => {
    res.send(getHeaderHTML("Add Campaign") + `
        <a href="/campaigns">&larr; Back to Campaigns</a>
        <h1>Add New Campaign</h1>
        <form action="/campaigns/add" method="POST">
            <label>Campaign Name:</label>
            <input type="text" name="campaign_name" required placeholder="e.g. Vormaxia Fall Arc">

            <label>Hook / Synopsis:</label>
            <textarea name="hook_synopsis" rows="3" placeholder="Brief description of the story hook..."></textarea>

            <label>Format Type:</label>
            <select name="format_type" required>
                <option value="In-Person">In-Person</option>
                <option value="Hybrid">Hybrid</option>
                <option value="Online">Online</option>
                <option value="PBP">PBP (Play-by-Post)</option>
            </select>

            <label>Duration Type:</label>
            <select name="duration_type" required>
                <option value="Full-Length">Full-Length</option>
                <option value="Oneshot">Oneshot</option>
            </select>

            <label>Timing Details (e.g. Fall 2025 or November 15, 2026):</label>
            <input type="text" name="timing_details" required placeholder="Fall 2025">

            <button type="submit">Save Campaign</button>
        </form>
    </body></html>`);
});

// HANDLE ADD CAMPAIGN POST
app.post('/campaigns/add', (req, res) => {
    const { campaign_name, hook_synopsis, format_type, duration_type, timing_details } = req.body;
    const query = `INSERT INTO campaigns (campaign_name, hook_synopsis, format_type, duration_type, timing_details) VALUES (?, ?, ?, ?, ?)`;
    
    db.run(query, [campaign_name, hook_synopsis, format_type, duration_type, timing_details], (err) => {
        if (err) return res.status(500).send(err.message);
        res.redirect('/campaigns');
    });
});

// EDIT CAMPAIGN FORM
app.get('/campaigns/edit/:id', (req, res) => {
    const campId = req.params.id;
    db.get(`SELECT * FROM campaigns WHERE campaign_id = ?`, [campId], (err, camp) => {
        if (err || !camp) return res.status(404).send('Campaign not found');

        res.send(getHeaderHTML("Edit Campaign") + `
            <a href="/campaigns">&larr; Back to Campaigns</a>
            <h1>Edit Campaign: ${camp.campaign_name}</h1>
            <form action="/campaigns/edit/${camp.campaign_id}" method="POST">
                <label>Campaign Name:</label>
                <input type="text" name="campaign_name" value="${camp.campaign_name}" required>

                <label>Hook / Synopsis:</label>
                <textarea name="hook_synopsis" rows="3">${camp.hook_synopsis || ''}</textarea>

                <label>Format Type:</label>
                <select name="format_type" required>
                    <option value="In-Person" ${camp.format_type === 'In-Person' ? 'selected' : ''}>In-Person</option>
                    <option value="Hybrid" ${camp.format_type === 'Hybrid' ? 'selected' : ''}>Hybrid</option>
                    <option value="Online" ${camp.format_type === 'Online' ? 'selected' : ''}>Online</option>
                    <option value="PBP" ${camp.format_type === 'PBP' ? 'selected' : ''}>PBP (Play-by-Post)</option>
                </select>

                <label>Duration Type:</label>
                <select name="duration_type" required>
                    <option value="Full-Length" ${camp.duration_type === 'Full-Length' ? 'selected' : ''}>Full-Length</option>
                    <option value="Oneshot" ${camp.duration_type === 'Oneshot' ? 'selected' : ''}>Oneshot</option>
                </select>

                <label>Timing Details:</label>
                <input type="text" name="timing_details" value="${camp.timing_details}" required>

                <button type="submit">Update Campaign</button>
            </form>
        </body></html>`);
    });
});

// HANDLE EDIT CAMPAIGN POST
app.post('/campaigns/edit/:id', (req, res) => {
    const campId = req.params.id;
    const { campaign_name, hook_synopsis, format_type, duration_type, timing_details } = req.body;
    const query = `UPDATE campaigns SET campaign_name = ?, hook_synopsis = ?, format_type = ?, duration_type = ?, timing_details = ? WHERE campaign_id = ?`;

    db.run(query, [campaign_name, hook_synopsis, format_type, duration_type, timing_details, campId], (err) => {
        if (err) return res.status(500).send(err.message);
        res.redirect('/campaigns');
    });
});

// DELETE CAMPAIGN
app.get('/campaigns/delete/:id', (req, res) => {
    const campId = req.params.id;
    db.run(`DELETE FROM campaigns WHERE campaign_id = ?`, [campId], (err) => {
        if (err) return res.status(500).send(err.message);
        res.redirect('/campaigns');
    });
});

// DETAILED CHARACTER VIEW PAGE
app.get('/character/:id', (req, res) => {
    const chrId = req.params.id;
    
    db.get(`SELECT * FROM characters WHERE chr_number = ?`, [chrId], (err, character) => {
        if (err || !character) return res.status(404).send('Character not found');

        db.all(`SELECT * FROM perks WHERE chr_number = ?`, [chrId], (err, perks) => {
            db.all(`SELECT * FROM attunes WHERE chr_number = ?`, [chrId], (err, attunes) => {
                db.all(`SELECT * FROM creature_abilities WHERE chr_number = ?`, [chrId], (err, abilities) => {
                    db.all(`SELECT * FROM items WHERE chr_number = ?`, [chrId], (err, items) => {
                        db.all(`SELECT c.* FROM campaigns c JOIN character_campaigns cc ON c.campaign_id = cc.campaign_id WHERE cc.chr_number = ?`, [chrId], (err, campaigns) => {

                            let html = getHeaderHTML(`${character.name} (${character.chr_number})`) + `
                            <div style="background: white; padding: 30px; border-radius: 8px; max-width: 700px; box-shadow: 0 4px 6px rgba(0,0,0,0.1);">
                                <h1>${character.chr_number}</h1>
                                <div class="meta" style="font-size: 1.1em; margin-bottom: 15px; color: #4a5568;">
                                    <strong>Name:</strong> ${character.name} (${character.player_name})<br>
                                    <strong>Background:</strong> ${character.background}${character.subbackground ? ` (${character.subbackground})` : ''}<br>
                                    <strong>Race/Species:</strong> ${character.race_species || 'N/A'}
                                </div>

                                ${character.backstory ? `
                                    <h3>Backstory</h3>
                                    <div class="backstory" style="background: #f7fafc; padding: 15px; border-left: 4px solid #3182ce; font-style: italic; margin-bottom: 20px;">${character.backstory}</div>
                                ` : ''}

                                <h3>Perks</h3>
                                ${perks.length > 0 ? `<ul>` + perks.map(p => `<li>${p.perk_name} (${p.source})</li>`).join('') + `</ul>` : '<p style="color: #718096;">None</p>'}

                                <h3>Attunes</h3>
                                ${attunes.length > 0 ? `<ul>` + attunes.map(a => `<li>${a.attune_name} (${a.source})</li>`).join('') + `</ul>` : '<p style="color: #718096;">None</p>'}

                                <h3>Creature Abilities</h3>
                                ${abilities.length > 0 ? `<ul>` + abilities.map(ab => `<li>${ab.ability_name} (${ab.source})</li>`).join('') + `</ul>` : '<p style="color: #718096;">None</p>'}

                                <h3>Items</h3>
                                ${items.length > 0 ? `<ul>` + items.map(i => `<li>${i.item_name}</li>`).join('') + `</ul>` : '<p style="color: #718096;">None</p>'}

                                <h3>Campaigns / Adventures</h3>
                                ${campaigns.length > 0 ? campaigns.map(camp => `
                                    <div class="campaign-box" style="background: #edf2f7; padding: 10px 15px; border-radius: 5px; margin-bottom: 10px;">
                                        <strong>${camp.campaign_name}</strong> (${camp.format_type} • ${camp.duration_type}: ${camp.timing_details})<br>
                                        <span style="font-size: 0.9em; color: #4a5568;">Hook: ${camp.hook_synopsis}</span>
                                    </div>
                                `).join('') : '<p style="color: #718096;">No campaigns recorded.</p>'}

                                ${character.rate_50_bonus ? `
                                    <h3>Rate 50 Bonus</h3>
                                    <p>${character.rate_50_bonus}</p>
                                ` : ''}

                                <div class="actions" style="margin-top: 25px;">
                                    <a class="btn" href="/edit/${character.chr_number}">Edit Character</a>
                                    <a class="btn" style="background: #e53e3e;" href="/delete/${character.chr_number}" onclick="return confirm('Are you sure you want to delete this character?');">Delete Character</a>
                                </div>
                            </div>
                        </body></html>`;
                        res.send(html);
                        });
                    });
                });
            });
        });
    });
});

// ADD CHARACTER FORM
app.get('/add', (req, res) => {
    const errorMsg = req.query.error || '';
    let backgroundOptions = ALLOWED_BACKGROUNDS.map(bg => `<option value="${bg}">${bg}</option>`).join('');

    db.all(`SELECT * FROM campaigns`, [], (err, campaigns) => {
        let campaignCheckboxes = campaigns.map(c => `
            <label style="font-weight: normal; display: block; margin-bottom: 5px;">
                <input type="checkbox" name="campaigns" value="${c.campaign_id}"> <strong>${c.campaign_name}</strong> (${c.duration_type} - ${c.timing_details})
            </label>
        `).join('');

        res.send(getHeaderHTML("Add Character") + `
            <h1>Add New Character</h1>
            
            ${errorMsg ? `<div class="error"><strong>Error:</strong> ${decodeURIComponent(errorMsg)}</div>` : ''}

            <form action="/add" method="POST">
                <label>CHR Number (Must start with CHR and have exactly 3 digits, e.g., CHR505):</label>
                <input type="text" name="chr_number" pattern="^CHR\\d{3}$" title="Must start with CHR followed by exactly 3 digits (e.g. CHR123)" placeholder="CHR505" required>

                <label>Character Name:</label>
                <input type="text" name="name" required>

                <label>Player Name:</label>
                <input type="text" name="player_name" required>

                <label>Background:</label>
                <select name="background" required>
                    <option value="">-- Select Background --</option>
                    ${backgroundOptions}
                </select>

                <label>Subbackground:</label>
                <input type="text" name="subbackground" placeholder="e.g. Wolverine, Preserver">

                <label>Race/Species:</label>
                <input type="text" name="race_species">

                <label>Backstory:</label>
                <textarea name="backstory"></textarea>

                <label>Campaigns Participated In:</label>
                <div class="checkbox-group">
                    ${campaignCheckboxes || 'No campaigns available. <a href="/campaigns/add">Create one first</a>.'}
                </div>

                <label>Perks (comma separated name:source):</label>
                <input type="text" name="perks" placeholder="Weapon Master: Brawling (Starting)">

                <label>Attunes (comma separated name:source):</label>
                <input type="text" name="attunes" placeholder="Cheetah Burst (Starting)">

                <label>Creature Abilities (comma separated name:source):</label>
                <input type="text" name="abilities" placeholder="Martial Heritage (Race)">

                <label>Items (comma separated item names):</label>
                <input type="text" name="items" placeholder="Legendary Ring of Vigor">

                <label>Rate 50 Bonus (Optional):</label>
                <textarea name="rate_50_bonus"></textarea>

                <button type="submit">Save Character</button>
            </form>
        </body></html>
        `);
    });
});

// HANDLE ADD CHARACTER POST (Transactional insert across character and child tables)
app.post('/add', (req, res) => {
    const { chr_number, name, player_name, background, subbackground, race_species, backstory, campaigns, perks, attunes, abilities, items, rate_50_bonus } = req.body;

    if (!CHR_REGEX.test(chr_number)) {
        return res.redirect(`/add?error=${encodeURIComponent(`Invalid CHR number "${chr_number}". It must start with "CHR" followed by exactly 3 digits.`)}`);
    }

    if (!ALLOWED_BACKGROUNDS.includes(background)) {
        return res.redirect(`/add?error=${encodeURIComponent(`Invalid background "${background}". Allowed: ${ALLOWED_BACKGROUNDS.join(', ')}`)}`);
    }

    const query = `INSERT INTO characters (chr_number, name, player_name, backstory, background, subbackground, race_species, rate_50_bonus) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`;

    db.serialize(() => {
        db.run(`BEGIN TRANSACTION`);
        db.run(query, [chr_number, name, player_name, backstory, background, subbackground, race_species, rate_50_bonus], (err) => {
            if (err) {
                db.run(`ROLLBACK`);
                return res.redirect(`/add?error=${encodeURIComponent(err.message)}`);
            }

            if (campaigns) {
                const campArray = Array.isArray(campaigns) ? campaigns : [campaigns];
                campArray.forEach(campId => {
                    db.run(`INSERT INTO character_campaigns (chr_number, campaign_id) VALUES (?, ?)`, [chr_number, campId]);
                });
            }

            if (perks) {
                perks.split(',').forEach(p => {
                    let parts = p.trim().split('(');
                    let pName = parts[0].trim();
                    let pSource = parts[1] ? parts[1].replace(')', '').trim() : '';
                    if (pName) db.run(`INSERT INTO perks (chr_number, perk_name, source) VALUES (?, ?, ?)`, [chr_number, pName, pSource]);
                });
            }
            if (attunes) {
                attunes.split(',').forEach(a => {
                    let parts = a.trim().split('(');
                    let aName = parts[0].trim();
                    let aSource = parts[1] ? parts[1].replace(')', '').trim() : '';
                    if (aName) db.run(`INSERT INTO attunes (chr_number, attune_name, source) VALUES (?, ?, ?)`, [chr_number, aName, aSource]);
                });
            }
            if (abilities) {
                abilities.split(',').forEach(ab => {
                    let parts = ab.trim().split('(');
                    let abName = parts[0].trim();
                    let abSource = parts[1] ? parts[1].replace(')', '').trim() : '';
                    if (abName) db.run(`INSERT INTO creature_abilities (chr_number, ability_name, source) VALUES (?, ?, ?)`, [chr_number, abName, abSource]);
                });
            }
            if (items) {
                items.split(',').forEach(it => {
                    if (it.trim()) {
                        db.run(`INSERT INTO items (chr_number, item_name) VALUES (?, ?)`, [chr_number, it.trim()]);
                    }
                });
            }

            db.run(`COMMIT`, (commitErr) => {
                if (commitErr) {
                    db.run(`ROLLBACK`);
                    return res.redirect(`/add?error=${encodeURIComponent(commitErr.message)}`);
                }
                res.redirect(`/character/${chr_number}`);
            });
        });
    });
});

// DELETE CHARACTER
app.get('/delete/:id', (req, res) => {
    const chrId = req.params.id;
    db.run(`DELETE FROM characters WHERE chr_number = ?`, [chrId], (err) => {
        if (err) return res.status(500).send(err.message);
        res.redirect('/');
    });
});

// EDIT CHARACTER FORM
app.get('/edit/:id', (req, res) => {
    const chrId = req.params.id;
    db.get(`SELECT * FROM characters WHERE chr_number = ?`, [chrId], (err, character) => {
        if (err || !character) return res.status(404).send('Character not found');

        db.all(`SELECT * FROM perks WHERE chr_number = ?`, [chrId], (err, perksList) => {
            db.all(`SELECT * FROM attunes WHERE chr_number = ?`, [chrId], (err, attunesList) => {
                db.all(`SELECT * FROM creature_abilities WHERE chr_number = ?`, [chrId], (err, abilitiesList) => {
                    db.all(`SELECT * FROM items WHERE chr_number = ?`, [chrId], (err, itemsList) => {
                        db.all(`SELECT campaign_id FROM character_campaigns WHERE chr_number = ?`, [chrId], (err, linkedCamps) => {
                            db.all(`SELECT * FROM campaigns`, [], (err, allCampaigns) => {

                                let backgroundOptions = ALLOWED_BACKGROUNDS.map(bg => `<option value="${bg}" ${character.background === bg ? 'selected' : ''}>${bg}</option>`).join('');
                                
                                const linkedIds = linkedCamps.map(lc => lc.campaign_id);
                                let campaignCheckboxes = allCampaigns.map(c => `
                                    <label style="font-weight: normal; display: block; margin-bottom: 5px;">
                                        <input type="checkbox" name="campaigns" value="${c.campaign_id}" ${linkedIds.includes(c.campaign_id) ? 'checked' : ''}> <strong>${c.campaign_name}</strong> (${c.duration_type} - ${c.timing_details})
                                    </label>
                                `).join('');

                                let perksStr = perksList.map(p => p.source ? `${p.perk_name} (${p.source})` : p.perk_name).join(', ');
                                let attunesStr = attunesList.map(a => a.source ? `${a.attune_name} (${a.source})` : a.attune_name).join(', ');
                                let abilitiesStr = abilitiesList.map(ab => ab.source ? `${ab.ability_name} (${ab.source})` : ab.ability_name).join(', ');
                                let itemsStr = itemsList.map(i => i.item_name).join(', ');

                                const errorMsg = req.query.error || '';

                                res.send(getHeaderHTML("Edit Character") + `
                                    <h1>Edit Character: ${character.chr_number}</h1>
                                    
                                    ${errorMsg ? `<div class="error"><strong>Error:</strong> ${decodeURIComponent(errorMsg)}</div>` : ''}

                                    <form action="/edit/${character.chr_number}" method="POST">
                                        <label>Character Name:</label>
                                        <input type="text" name="name" value="${character.name}" required>

                                        <label>Player Name:</label>
                                        <input type="text" name="player_name" value="${character.player_name}" required>

                                        <label>Background:</label>
                                        <select name="background" required>
                                            ${backgroundOptions}
                                        </select>

                                        <label>Subbackground:</label>
                                        <input type="text" name="subbackground" value="${character.subbackground || ''}">

                                        <label>Race/Species:</label>
                                        <input type="text" name="race_species" value="${character.race_species || ''}">

                                        <label>Backstory:</label>
                                        <textarea name="backstory">${character.backstory || ''}</textarea>

                                        <label>Campaigns Participated In:</label>
                                        <div class="checkbox-group">
                                            ${campaignCheckboxes || 'No campaigns available.'}
                                        </div>

                                        <label>Perks (comma separated name:source):</label>
                                        <input type="text" name="perks" value="${perksStr}">

                                        <label>Attunes (comma separated name:source):</label>
                                        <input type="text" name="attunes" value="${attunesStr}">

                                        <label>Creature Abilities (comma separated name:source):</label>
                                        <input type="text" name="abilities" value="${abilitiesStr}">

                                        <label>Items (comma separated item names):</label>
                                        <input type="text" name="items" value="${itemsStr}">

                                        <label>Rate 50 Bonus:</label>
                                        <textarea name="rate_50_bonus">${character.rate_50_bonus || ''}</textarea>

                                        <button type="submit">Update Character</button>
                                    </form>
                                </body></html>
                                `);
                            });
                        });
                    });
                });
            });
        });
    });
});

// HANDLE EDIT CHARACTER POST (Transactional update across character and child tables)
app.post('/edit/:id', (req, res) => {
    const chrId = req.params.id;
    const { name, player_name, background, subbackground, race_species, backstory, campaigns, perks, attunes, abilities, items, rate_50_bonus } = req.body;

    if (!ALLOWED_BACKGROUNDS.includes(background)) {
        return res.redirect(`/edit/${chrId}?error=${encodeURIComponent(`Invalid background. Allowed: ${ALLOWED_BACKGROUNDS.join(', ')}`)}`);
    }

    const query = `UPDATE characters SET name = ?, player_name = ?, backstory = ?, background = ?, subbackground = ?, race_species = ?, rate_50_bonus = ? WHERE chr_number = ?`;

    db.serialize(() => {
        db.run(`BEGIN TRANSACTION`);
        db.run(query, [name, player_name, backstory, background, subbackground, race_species, rate_50_bonus, chrId], (err) => {
            if (err) {
                db.run(`ROLLBACK`);
                return res.redirect(`/edit/${chrId}?error=${encodeURIComponent(err.message)}`);
            }

            db.run(`DELETE FROM perks WHERE chr_number = ?`, [chrId]);
            db.run(`DELETE FROM attunes WHERE chr_number = ?`, [chrId]);
            db.run(`DELETE FROM creature_abilities WHERE chr_number = ?`, [chrId]);
            db.run(`DELETE FROM items WHERE chr_number = ?`, [chrId]);
            db.run(`DELETE FROM character_campaigns WHERE chr_number = ?`, [chrId]);

            if (campaigns) {
                const campArray = Array.isArray(campaigns) ? campaigns : [campaigns];
                campArray.forEach(campId => {
                    db.run(`INSERT INTO character_campaigns (chr_number, campaign_id) VALUES (?, ?)`, [chrId, campId]);
                });
            }

            if (perks) {
                perks.split(',').forEach(p => {
                    let parts = p.trim().split('(');
                    let pName = parts[0].trim();
                    let pSource = parts[1] ? parts[1].replace(')', '').trim() : '';
                    if (pName) db.run(`INSERT INTO perks (chr_number, perk_name, source) VALUES (?, ?, ?)`, [chrId, pName, pSource]);
                });
            }
            if (attunes) {
                attunes.split(',').forEach(a => {
                    let parts = a.trim().split('(');
                    let aName = parts[0].trim();
                    let aSource = parts[1] ? parts[1].replace(')', '').trim() : '';
                    if (aName) db.run(`INSERT INTO attunes (chr_number, attune_name, source) VALUES (?, ?, ?)`, [chrId, aName, aSource]);
                });
            }
            if (abilities) {
                abilities.split(',').forEach(ab => {
                    let parts = ab.trim().split('(');
                    let abName = parts[0].trim();
                    let abSource = parts[1] ? parts[1].replace(')', '').trim() : '';
                    if (abName) db.run(`INSERT INTO creature_abilities (chr_number, ability_name, source) VALUES (?, ?, ?)`, [chrId, abName, abSource]);
                });
            }
            if (items) {
                items.split(',').forEach(it => {
                    if (it.trim()) {
                        db.run(`INSERT INTO items (chr_number, item_name) VALUES (?, ?)`, [chrId, it.trim()]);
                    }
                });
            }

            db.run(`COMMIT`, (commitErr) => {
                if (commitErr) {
                    db.run(`ROLLBACK`);
                    return res.redirect(`/edit/${chrId}?error=${encodeURIComponent(commitErr.message)}`);
                }
                res.redirect(`/character/${chrId}`);
            });
        });
    });
});

// REPORT & STATS (Updated with Campaign Filtering)
app.get('/report', (req, res) => {
    db.all(`SELECT DISTINCT background FROM characters WHERE background IS NOT NULL`, [], (err, backgrounds) => {
        db.all(`SELECT DISTINCT subbackground FROM characters WHERE subbackground IS NOT NULL AND subbackground != ''`, [], (err, subbackgrounds) => {
            db.all(`SELECT DISTINCT race_species FROM characters WHERE race_species IS NOT NULL AND race_species != ''`, [], (err, races) => {
                db.all(`SELECT DISTINCT player_name FROM characters WHERE player_name IS NOT NULL AND player_name != ''`, [], (err, players) => {
                    db.all(`SELECT * FROM campaigns`, [], (err, allCampaigns) => {

                        const selectedBg = req.query.background || '';
                        const selectedSubBg = req.query.subbackground || '';
                        const selectedRace = req.query.race || '';
                        const selectedPlayer = req.query.player || '';
                        const selectedCampaign = req.query.campaign_id || '';

                        let query = `SELECT DISTINCT c.* FROM characters c`;
                        let params = [];
                        let conditions = [];

                        if (selectedCampaign) {
                            query += ` JOIN character_campaigns cc ON c.chr_number = cc.chr_number`;
                            conditions.push(`cc.campaign_id = ?`);
                            params.push(selectedCampaign);
                        }

                        if (selectedBg) {
                            conditions.push(`c.background = ?`);
                            params.push(selectedBg);
                        }
                        if (selectedSubBg) {
                            conditions.push(`c.subbackground = ?`);
                            params.push(selectedSubBg);
                        }
                        if (selectedRace) {
                            conditions.push(`c.race_species = ?`);
                            params.push(selectedRace);
                        }
                        if (selectedPlayer) {
                            conditions.push(`c.player_name = ?`);
                            params.push(selectedPlayer);
                        }

                        if (conditions.length > 0) {
                            query += ` WHERE ` + conditions.join(' AND ');
                        }

                        db.all(query, params, (err, characters) => {
                            if (err) return res.status(500).send(err.message);

                            let campaignOptions = allCampaigns.map(c => 
                                `<option value="${c.campaign_id}" ${selectedCampaign == c.campaign_id ? 'selected' : ''}>${c.campaign_name} (${c.timing_details})</option>`
                            ).join('');

                            let html = getHeaderHTML("Character Report & Statistics") + `
                                <h1>Filterable Report & Statistics</h1>
                                <form method="GET" action="/report">
                                    <label>Filter by Campaign:</label>
                                    <select name="campaign_id">
                                        <option value="">-- All Campaigns --</option>
                                        ${campaignOptions}
                                    </select>

                                    <label>Filter by Background:</label>
                                    <select name="background">
                                        <option value="">-- All Backgrounds --</option>
                                        `;
                                        backgrounds.forEach(b => {
                                            html += `<option value="${b.background}" ${selectedBg === b.background ? 'selected' : ''}>${b.background}</option>`;
                                        });
                            html += `</select>

                                    <label>Filter by Subbackground:</label>
                                    <select name="subbackground">
                                        <option value="">-- All Subbackgrounds --</option>
                                        `;
                                        subbackgrounds.forEach(sb => {
                                            html += `<option value="${sb.subbackground}" ${selectedSubBg === sb.subbackground ? 'selected' : ''}>${sb.subbackground}</option>`;
                                        });
                            html += `</select>

                                    <label>Filter by Race/Species:</label>
                                    <select name="race">
                                        <option value="">-- All Races --</option>
                                        `;
                                        races.forEach(r => {
                                            html += `<option value="${r.race_species}" ${selectedRace === r.race_species ? 'selected' : ''}>${r.race_species}</option>`;
                                        });
                            html += `</select>

                                    <label>Filter by Player:</label>
                                    <select name="player">
                                        <option value="">-- All Players --</option>
                                        `;
                                        players.forEach(p => {
                                            html += `<option value="${p.player_name}" ${selectedPlayer === p.player_name ? 'selected' : ''}>${p.player_name}</option>`;
                                        });
                            html += `</select>

                                    <button type="submit">Generate Report</button>
                                </form>

                                <div class="stats">
                                    <strong>Report Statistics:</strong> Total Matching Characters: ${characters.length}
                                </div>

                                <table>
                                    <tr>
                                        <th>CHR #</th>
                                        <th>Name</th>
                                        <th>Player</th>
                                        <th>Background (Subbackground)</th>
                                        <th>Race/Species</th>
                                    </tr>`;

                            characters.forEach(c => {
                                const bgDisplay = c.subbackground ? `${c.background} (${c.subbackground})` : c.background;
                                html += `<tr>
                                    <td><strong>${c.chr_number}</strong></td>
                                    <td><a class="char-link" href="/character/${c.chr_number}">${c.name}</a></td>
                                    <td>${c.player_name}</td>
                                    <td>${bgDisplay}</td>
                                    <td>${c.race_species}</td>
                                </tr>`;
                            });

                            html += `</table></body></html>`;
                            res.send(html);
                        });
                    });
                });
            });
        });
    });
});

app.listen(PORT, () => {
    console.log(`Server is running at http://localhost:${PORT}`);
});