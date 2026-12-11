// 1. Supabase Setup
const SUPABASE_URL = 'https://yxzbauyokazymvviicbx.supabase.co';
const SUPABASE_KEY = 'sb_publishable_ZKjEoSWv2Z_inrn4v-VmsQ_WYvdlcsu';
const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

let currentRequestId = null;
let activeCommentRequestId = null;
let selectedPostId = null;

// 2. LOAD FEED
async function loadRequests(filter = 'Business') {
    const { data: { user } } = await supabaseClient.auth.getUser();
    
    let query = supabaseClient
        .from('help_requests')
        .select('*, likes(count), favorites(count), comments(count)')
        .order('is_promoted', { ascending: false })
        .order('created_at', { ascending: false });

    if (filter === 'Business') {
        query = query.eq('category', 'Business');
    }

    const { data, error } = await query;
    const container = document.getElementById('feed-container');

    if (error || !data || data.length === 0) {
        container.innerHTML = `<div class="feed-item" style="display:flex; justify-content:center; align-items:center; color:gray;">No posts in this category yet.</div>`;
        return;
    }

    let userLikes = [];
    let userFavs = [];
    let userFollows = [];
    
    if (user) {
        const { data: likesData } = await supabaseClient.from('likes').select('request_id').eq('user_email', user.email);
        const { data: favsData } = await supabaseClient.from('favorites').select('request_id').eq('user_email', user.email);
        const { data: followData } = await supabaseClient.from('follows').select('following_email').eq('follower_email', user.email);
        
        if (likesData) userLikes = likesData.map(l => l.request_id);
        if (favsData) userFavs = favsData.map(f => f.request_id);
        if (followData) userFollows = followData.map(f => f.following_email);
    }

    let html = '';
    data.forEach(req => {
        const displayName = req.user_email ? req.user_email.split('@')[0] : 'User';
        const badge = req.category === 'Business' ? `<span class="feed-badge">💼 VERIFIED</span>` : '';
        
        const likeCount = req.likes[0]?.count || 0;
        const favCount = req.favorites[0]?.count || 0;
        const commentCount = req.comments[0]?.count || 0;
        const shareCount = req.shares || 0;

        const isLiked = userLikes.includes(req.id);
        const isFav = userFavs.includes(req.id);
        const isFollowing = userFollows.includes(req.user_email);
        
        const heartIcon = isLiked ? '❤️' : '🤍';
        const starIcon = isFav ? '⭐' : '☆';

        html += `
            <div class="feed-item">
                ${req.image_url ? `<img src="${req.image_url}" class="feed-image">` : `<div style="height:100%; background:#222;"></div>`}
                
                <div class="side-actions">
                    <button class="action-btn" onclick="toggleLike('${req.id}', ${isLiked})">${heartIcon}<span>${likeCount}</span></button>
                    <button class="action-btn" onclick="toggleFollow('${req.user_email}', ${isFollowing})" style="color: ${isFollowing ? '#2ecc71' : 'white'}; font-size: 20px;">${isFollowing ? '✔️' : '➕'}<span>Follow</span></button>
                    <button class="action-btn" onclick="openComments('${req.id}')">💬<span>${commentCount}</span></button>
                    <button class="action-btn" onclick="sharePost('${req.id}', '${req.title}', '${req.description}')">↗️<span>${shareCount}</span></button>
                    <button class="action-btn" onclick="toggleFavorite('${req.id}', ${isFav})">${starIcon}<span>${favCount}</span></button>
                    <button class="action-btn" onclick="openPostOptions('${req.id}')" style="margin-top: 10px;">⋮<span></span></button>
                </div>

                <div class="feed-overlay">
                    ${badge}
                    <div class="feed-title">${req.title}</div>
                    <div class="feed-desc">${req.description}</div>
                    <div style="font-size: 12px; color: #ccc;">@${displayName}</div>
                </div>
            </div>
        `;
    });
    container.innerHTML = html;
}

// 3. LIKE LOGIC
async function toggleLike(id, isLiked) {
    const { data: { user } } = await supabaseClient.auth.getUser();
    if (!user) return;
    if (isLiked) await supabaseClient.from('likes').delete().eq('request_id', id).eq('user_email', user.email);
    else await supabaseClient.from('likes').insert([{ request_id: id, user_email: user.email }]);
    loadRequests(); 
}

// 4. FOLLOW LOGIC
async function toggleFollow(posterEmail, isFollowing) {
    const { data: { user } } = await supabaseClient.auth.getUser();
    if (!user) return;
    if (user.email === posterEmail) { alert("You can't follow yourself!"); return; }
    if (isFollowing) await supabaseClient.from('follows').delete().eq('follower_email', user.email).eq('following_email', posterEmail);
    else await supabaseClient.from('follows').insert([{ follower_email: user.email, following_email: posterEmail }]);
    loadRequests(); 
}

// 5. FAVORITE LOGIC
async function toggleFavorite(id, isFav) {
    const { data: { user } } = await supabaseClient.auth.getUser();
    if (!user) return;
    if (isFav) await supabaseClient.from('favorites').delete().eq('request_id', id).eq('user_email', user.email);
    else await supabaseClient.from('favorites').insert([{ request_id: id, user_email: user.email }]);
    loadRequests(); 
}

// 6. SHARE LOGIC
async function sharePost(id, title, desc) {
    navigator.clipboard.writeText(`Check out this post on HelpMe: "${title}" - ${desc}`);
    const { data: req } = await supabaseClient.from('help_requests').select('shares').eq('id', id).single();
    if (req) await supabaseClient.from('help_requests').update({ shares: (req.shares || 0) + 1 }).eq('id', id);
    alert("Post link copied to clipboard!");
    loadRequests();
}

// 7. COMMENTS SYSTEM
async function openComments(requestId) {
    activeCommentRequestId = requestId;
    document.getElementById('comment-modal').style.display = 'flex';
    const { data, error } = await supabaseClient.from('comments').select('*').eq('request_id', requestId).order('created_at', { ascending: true });
    const list = document.getElementById('comments-list');
    if (error || !data || data.length === 0) { list.innerHTML = ``; return; }
    let html = '';
    data.forEach(c => {
        html += `<div style="margin-bottom: 15px; border-bottom: 1px solid #eee; padding-bottom: 10px;"><strong style="color: #2c3e50;">@${c.user_email.split('@')[0]}</strong><p style="margin: 5px 0; font-size: 14px;">${c.content}</p></div>`;
    });
    list.innerHTML = html;
    list.scrollTop = list.scrollHeight; 
}

async function submitComment() {
    const input = document.getElementById('comment-input');
    const text = input.value.trim();
    if (!text) return;
    const { data: { user } } = await supabaseClient.auth.getUser();
    if (!user) return;
    await supabaseClient.from('comments').insert([{ request_id: activeCommentRequestId, user_email: user.email, content: text }]);
    input.value = '';
    openComments(activeCommentRequestId);
    loadRequests(); 
}

// 8. CREATE POST
async function createRequest() {
    const title = document.getElementById('req-title').value;
    const desc = document.getElementById('req-desc').value;
    const fileInput = document.getElementById('req-image');
    const file = fileInput.files[0];
    
    if (!title || !desc || !file) {
        alert("Please add an image, title, and description.");
        return;
    }

    const { data: { user } } = await supabaseClient.auth.getUser();
    if (!user) return;
    
    let imageUrl = null;
    if (file) {
        const fileName = `${Date.now()}.${file.name.split('.').pop()}`;
        await supabaseClient.storage.from('request-images').upload(fileName, file);
        const { data } = supabaseClient.storage.from('request-images').getPublicUrl(fileName);
        imageUrl = data.publicUrl;
    }
    
    const { error } = await supabaseClient.from('help_requests').insert([{ title, description: desc, user_email: user.email, image_url: imageUrl, category: 'Business' }]);
    
    if (!error) { 
        alert("Posted!"); 
        document.getElementById('post-image-preview').style.display = 'none';
        document.getElementById('camera-placeholder').style.display = 'block';
        document.getElementById('post-details-overlay').style.display = 'none';
        document.getElementById('post-btn-container').style.display = 'none';
        document.getElementById('req-image').value = '';
        loadRequests(); 
        switchTab('home'); 
    } else {
        alert("Error: " + error.message);
    }
}

// 8.1 PREVIEW POST IMAGE
function previewImage(event) {
    const file = event.target.files[0];
    if (file) {
        const reader = new FileReader();
        reader.onload = function(e) {
            const imgPreview = document.getElementById('post-image-preview');
            imgPreview.src = e.target.result;
            imgPreview.style.display = 'block';
            document.getElementById('camera-placeholder').style.display = 'none';
            document.getElementById('post-details-overlay').style.display = 'block';
            document.getElementById('post-btn-container').style.display = 'block';
        };
        reader.readAsDataURL(file);
    }
}

// 8.2 PREVIEW PROFILE AVATAR
function previewProfileAvatar(event) {
    const file = event.target.files[0];
    if (file) {
        const reader = new FileReader();
        reader.onload = function(e) {
            document.getElementById('edit-avatar-preview').src = e.target.result;
        };
        reader.readAsDataURL(file);
    }
}

// 9. TAB SWITCHING
function switchTab(tabName) {
    document.querySelectorAll('.tab-content').forEach(t => t.style.display = 'none');
    document.getElementById('feed-container').style.display = 'none';
    const topTabs = document.querySelector('.top-tabs');
    
    if (tabName === 'home') {
        document.getElementById('main-app').style.display = 'block';
        document.getElementById('feed-container').style.display = 'block';
        topTabs.style.display = 'flex'; 
        document.body.style.background = '#000'; 
        loadRequests();
    } else {
        document.getElementById('tab-' + tabName).style.display = 'block';
        topTabs.style.display = 'none'; 
        document.body.style.background = '#f4f4f9'; 
        if (tabName === 'profile') loadMyProfile(); 
    }
    
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    if (tabName === 'home') document.querySelectorAll('.nav-btn')[0].classList.add('active');
    if (tabName === 'post') document.querySelectorAll('.nav-btn')[1].classList.add('active');
    if (tabName === 'inbox') document.querySelectorAll('.nav-btn')[2].classList.add('active');
    if (tabName === 'profile') document.querySelectorAll('.nav-btn')[3].classList.add('active');
}

// 10. AUTH
async function logIn() {
    const email = document.getElementById('auth-email').value;
    const password = document.getElementById('auth-password').value;
    const { error } = await supabaseClient.auth.signInWithPassword({ email, password });
    if (!error) checkUser();
}
async function signUp() {
    const email = document.getElementById('auth-email').value;
    const password = document.getElementById('auth-password').value;
    const { error } = await supabaseClient.auth.signUp({ email, password });
    if (!error) checkUser();
}
async function logOut() { await supabaseClient.auth.signOut(); checkUser(); }
async function checkUser() {
    const { data: { user } } = await supabaseClient.auth.getUser();
    if (user) {
        document.getElementById('auth-box').style.display = 'none';
        document.getElementById('main-app').style.display = 'block';
        loadRequests();
    } else {
        document.getElementById('auth-box').style.display = 'block';
        document.getElementById('main-app').style.display = 'none';
    }
}

// 11. LOAD MY PROFILE
async function loadMyProfile() {
    const { data: { user } } = await supabaseClient.auth.getUser();
    if (!user) return;
    
    const { data: profile } = await supabaseClient.from('profiles').select('*').eq('id', user.id).single();
    
    if (profile) {
        document.getElementById('profile-name-display').innerText = profile.full_name || `@${user.email.split('@')[0]}`;
        document.getElementById('profile-bio-display').innerText = profile.bio || "No bio yet. Tap edit to add one!";
        if (profile.avatar_url) {
            document.getElementById('profile-avatar-display').src = profile.avatar_url;
            document.getElementById('edit-avatar-preview').src = profile.avatar_url;
        }
        
        const socialLinkBtn = document.getElementById('profile-social-link');
        if (profile.social_link) {
            socialLinkBtn.href = profile.social_link;
            socialLinkBtn.style.display = 'inline-block';
        } else {
            socialLinkBtn.style.display = 'none';
        }

        document.getElementById('edit-name').value = profile.full_name || '';
        document.getElementById('edit-bio').value = profile.bio || '';
        document.getElementById('edit-social-link').value = profile.social_link || '';
    }
    
    const { count: postCount } = await supabaseClient.from('help_requests').select('*', { count: 'exact', head: true }).eq('user_email', user.email);
    const { count: followersCount } = await supabaseClient.from('follows').select('*', { count: 'exact', head: true }).eq('following_email', user.email);
    const { count: followingCount } = await supabaseClient.from('follows').select('*', { count: 'exact', head: true }).eq('follower_email', user.email);
    
    document.getElementById('profile-stat-posts').innerText = postCount || 0;
    document.getElementById('profile-stat-followers').innerText = followersCount || 0;
    document.getElementById('profile-stat-following').innerText = followingCount || 0;
    
    const { data: myPosts } = await supabaseClient.from('help_requests').select('*').eq('user_email', user.email).order('created_at', { ascending: false });
    const grid = document.getElementById('my-posts-grid');
    
    if (!myPosts || myPosts.length === 0) { grid.innerHTML = `<p style="color: gray; grid-column: span 3;">You haven't posted anything yet.</p>`; return; }
    
    let html = '';
    myPosts.forEach(post => {
        html += `
            <div onclick="window.open('${post.image_url}', '_blank')" style="position: relative; background: #ddd; overflow: hidden; aspect-ratio: 1/1; cursor: pointer;">
                ${post.image_url ? `<img src="${post.image_url}" style="width: 100%; height: 100%; object-fit: cover;">` : `<div style="display:flex; justify-content:center; align-items:center; height:100%; color:gray; font-size:10px;">No Image</div>`}
            </div>
        `;
    });
    grid.innerHTML = html;
}

// 12. SAVE PROFILE EDITS
async function saveProfile() {
    const { data: { user } } = await supabaseClient.auth.getUser();
    if (!user) return;
    
    const name = document.getElementById('edit-name').value;
    const bio = document.getElementById('edit-bio').value;
    const socialLink = document.getElementById('edit-social-link').value;
    const fileInput = document.getElementById('edit-avatar');
    const file = fileInput.files[0];
    
    let avatarUrl = document.getElementById('profile-avatar-display').src;
    
    if (file) {
        const fileName = `avatar-${Date.now()}.${file.name.split('.').pop()}`;
        await supabaseClient.storage.from('request-images').upload(fileName, file);
        const { data } = supabaseClient.storage.from('request-images').getPublicUrl(fileName);
        avatarUrl = data.publicUrl;
    }
    
    const { error } = await supabaseClient.from('profiles').upsert({ 
        id: user.id, 
        username: user.email.split('@')[0], 
        full_name: name, 
        bio: bio, 
        avatar_url: avatarUrl, 
        social_link: socialLink
    });
    
    if (!error) { alert("Profile Updated!"); switchTab('profile'); }
    else { alert("Error: " + error.message); }
}

// 13. POST OPTIONS MENU
function openPostOptions(id) {
    selectedPostId = id;
    document.getElementById('post-options-menu').style.display = 'block';
}
function copyPostLink() {
    navigator.clipboard.writeText(`https://helpme.app/post/${selectedPostId}`);
    alert("Link copied to clipboard!");
    document.getElementById('post-options-menu').style.display = 'none';
}
function promotePost() {
    alert("🎉 Your post is now being promoted!");
    document.getElementById('post-options-menu').style.display = 'none';
}
async function deletePost() {
    const confirmDelete = confirm("Are you sure you want to delete this post forever?");
    if (!confirmDelete) return;
    const { error } = await supabaseClient.from('help_requests').delete().eq('id', selectedPostId);
    if (!error) {
        alert("Post deleted!");
        document.getElementById('post-options-menu').style.display = 'none';
        loadRequests(); 
    }
}

// 14. DELETE ACCOUNT
async function deleteAccount() {
    const confirmDelete = confirm("WARNING: This will permanently delete your account, your profile, and all your posts. This cannot be undone. Are you sure?");
    if (!confirmDelete) return;

    const { data: { user } } = await supabaseClient.auth.getUser();
    if (!user) return;

    const { error } = await supabaseClient.rpc('delete_user_account');

    if (error) {
        alert("Error deleting account: " + error.message);
    } else {
        alert("Your account has been deleted. We're sad to see you go!");
        logOut();
    }
}
// ... (Keep all your current app.js code above this line) ...

// 15. PASSWORD HELPERS (Show/Hide & Forgot)
function togglePassword() {
    const passwordInput = document.getElementById('auth-password');
    const checkbox = document.getElementById('show-password');
    
    if (checkbox.checked) {
        passwordInput.type = 'text';
    } else {
        passwordInput.type = 'password';
    }
}

async function forgotPassword() {
    const email = document.getElementById('auth-email').value;
    if (!email) {
        alert("Please type your email address in the box first, then click Forgot Password.");
        return;
    }
    const { data, error } = await supabaseClient.auth.resetPasswordForEmail(email);
    if (error) {
        alert("Error: " + error.message);
    } else {
        alert("Password reset link sent! Check your email inbox.");
    }
}

// 16. INBOX & ACTIVITIES
async function loadInbox(filter = 'all') {
    const { data: { user } } = await supabaseClient.auth.getUser();
    if (!user) return;

    const list = document.getElementById('inbox-list');
    list.innerHTML = `<p>Loading activities...</p>`;

    // 1. Fetch user's posts to see who liked/commented
    const { data: myPosts } = await supabaseClient.from('help_requests').select('id').eq('user_email', user.email);
    if (!myPosts || myPosts.length === 0) {
        list.innerHTML = `<p style="color: gray;">No activities yet. Post something to get likes and comments!</p>`;
        return;
    }
    const postIds = myPosts.map(p => p.id);

    // 2. Fetch Likes
    const { data: likes } = await supabaseClient.from('likes').select('user_email, created_at, request_id').in('request_id', postIds);
    
    // 3. Fetch Comments
    const { data: comments } = await supabaseClient.from('comments').select('user_email, content, created_at, request_id').in('request_id', postIds);

    let activities = [];

    if (filter === 'all' || filter === 'likes') {
        if (likes) likes.forEach(l => activities.push({ type: 'like', user: l.user_email, time: l.created_at }));
    }
    if (filter === 'all' || filter === 'comments') {
        if (comments) comments.forEach(c => activities.push({ type: 'comment', user: c.user_email, text: c.content, time: c.created_at }));
    }

    // Sort by time
    activities.sort((a, b) => new Date(b.time) - new Date(a.time));

    if (activities.length === 0) {
        list.innerHTML = `<p style="color: gray;">No ${filter} activities yet.</p>`;
        return;
    }

    let html = '';
    activities.forEach(act => {
        const icon = act.type === 'like' ? '❤️' : '💬';
        const text = act.type === 'like' ? `<strong>@${act.user.split('@')[0]}</strong> liked your post.` : `<strong>@${act.user.split('@')[0]}</strong> commented: "${act.text}"`;
        
        html += `
            <div class="card" style="margin-bottom: 10px; display: flex; align-items: center; gap: 10px; padding: 10px;">
                <div style="font-size: 24px;">${icon}</div>
                <div>
                    <p style="margin: 0; font-size: 14px; color: #333;">${text}</p>
                    <small style="color: gray;">${new Date(act.time).toLocaleDateString()}</small>
                </div>
            </div>
        `;
    });
    list.innerHTML = html;
}

// Update switchTab to handle the new Friends and Inbox tabs
const originalSwitchTab = switchTab;
switchTab = function(tabName) {
    originalSwitchTab(tabName);
    if (tabName === 'inbox') loadInbox('all');
    if (tabName === 'friends') {
        document.getElementById('friends-list').innerHTML = `<p style="color: gray;">No friends yet. Start following people to see them here!</p>`;
    }
};

// Start the app
checkUser();