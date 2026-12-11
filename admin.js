const SUPABASE_URL = 'https://yxzbauyokazymvviicbx.supabase.co';
const SUPABASE_KEY = 'sb_publishable_ZKjEoSWv2Z_inrn4v-VmsQ_WYvdlcsu';
const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

async function loadAdminData() {
    // 1. Get the logged-in user
    const { data: { user } } = await supabaseClient.auth.getUser();
    if (!user) {
        window.location.href = 'index.html';
        return;
    }

    // 2. Check their profile
    const { data, error } = await supabaseClient
        .from('profiles')
        .select('is_admin')
        .eq('id', user.id);

    if (error) {
        alert("Database Error: " + error.message);
        return;
    }

    // 3. Check if they are an admin (safer check)
    let isAdmin = false;
    if (data && data.length > 0) {
        if (data[0].is_admin === true) {
            isAdmin = true;
        }
    }

    if (!isAdmin) {
        alert("Access Denied. You are not an admin.");
        return;
    }

    // 4. Show the dashboard!
    document.getElementById('admin-loading').style.display = 'none';
    document.getElementById('admin-content').style.display = 'block';

    loadReports();
    loadUsers();
}

async function loadReports() {
    const { data: reports, error } = await supabaseClient
        .from('reports')
        .select('*')
        .order('created_at', { ascending: false });

    const list = document.getElementById('reports-list');
    if (error || !reports || reports.length === 0) {
        list.innerHTML = `<p style="color: green;">✅ No reports! The community is safe.</p>`;
        return;
    }

    let html = '';
    reports.forEach(report => {
        html += `
            <div class="card" style="border-left: 4px solid #e74c3c;">
                <p><strong>Reason:</strong> ${report.reason}</p>
                <small style="color: gray;">Reported by: ${report.reporter_email}</small>
                <br><br>
                <button onclick="deletePost('${report.request_id}', this)" style="background: #e74c3c; color: white; padding: 5px 10px; border: none; border-radius: 4px;">Delete Post</button>
                <button onclick="dismissReport('${report.id}', this)" style="background: #95a5a6; color: white; padding: 5px 10px; border: none; border-radius: 4px;">Dismiss</button>
            </div>
        `;
    });
    list.innerHTML = html;
}

async function loadUsers() {
    const { data: users, error } = await supabaseClient
        .from('profiles')
        .select('id, full_name, username, is_admin')
        .order('full_name');

    const list = document.getElementById('users-list');
    if (error || !users) {
        list.innerHTML = `<p>Error loading users.</p>`;
        return;
    }

    let html = '';
    users.forEach(u => {
        html += `
            <div class="card" style="padding: 10px;">
                <strong>${u.full_name || 'No Name'}</strong> (@${u.username}) 
                ${u.is_admin ? '<span style="color: red; font-size: 12px;">[ADMIN]</span>' : ''}
            </div>
        `;
    });
    list.innerHTML = html;
}

async function dismissReport(reportId, btn) {
    const { error } = await supabaseClient.from('reports').delete().eq('id', reportId);
    if (!error) btn.parentElement.remove();
}

async function deletePost(requestId, btn) {
    const confirmDelete = confirm("Delete this post permanently?");
    if (!confirmDelete) return;
    const { error } = await supabaseClient.from('help_requests').delete().eq('id', requestId);
    if (!error) {
        btn.parentElement.remove();
        alert("Post deleted.");
    }
}

// Start the app
loadAdminData();