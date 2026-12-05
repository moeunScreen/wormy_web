const  loadRanking= async (targetId) =>{
    const container = document.getElementById(targetId);
    if (!container) {
        console.error('랭킹 표시 영역을 찾을 수 없음:', targetId);
        return;
    }
    console.log('랭킹 조회 시작:', targetId);

    const { data, error } = await window.supabaseClient
        .from('rankings')
        .select('*')
        .order('best_score', { ascending: false })
        .limit(5);
    console.log('조회 데이터:', data);
    console.log('조회 오류:', error);
    if (error) {
        console.error('랭킹 조회 실패:', error);
        container.textContent = '랭킹을 불러오지 못했습니다.';
        return;
    }
    const rankingRows = Array.from({ length: 5 }, (_, index) => {
    const player = data[index];

    return `
        <tr class="${index < 3 ? `rank-${index + 1}` : ''}">
            <td>${index + 1}</td>
            <td>${player ? escapeHtml(player.nickname) : '-'}</td>
            <td>${player ? player.best_score : 0}</td>
        </tr>
    `;
        }).join('');

        container.innerHTML = `
        <h3 class="ranking-title">🏆&nbsp;&nbsp;&nbsp;&nbsp;순위표</h3>

        <table class="ranking-table">
            <thead>
            <tr>
                <th>순위</th>
                <th>닉네임</th>
                <th>최고 점수</th>
            </tr>
            </thead>
            <tbody>
               ${rankingRows}
            </tbody>
        </table>
        `;
            };

function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, char => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    })[char]);
}
// 최초 접속 시 랭킹 표시
document.addEventListener('DOMContentLoaded', () => {
    loadRanking('startRanking');
});