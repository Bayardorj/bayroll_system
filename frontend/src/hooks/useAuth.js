export function useAuth(){
    const token = localStorage.getItem('token');
    const role = localStorage.getItem('role');
    const username = localStorage.getItem('username');
    const isAdmin = role === 'admin';
    const isLoggedIn = !!token;

    return { token, role, username, isAdmin, isLoggedIn };
}