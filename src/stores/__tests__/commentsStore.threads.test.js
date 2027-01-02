// iPhone and Android read the same passage slightly differently (specs/android-reader R1.3).

jest.mock('../../services/commentsService', () => ({
  fetchBookComments: jest.fn(),
  createComment: jest.fn(),
}));
jest.mock('../../utils/enhancedStorage', () => ({
  __esModule: true,
  default: { getUserProfile: () => ({ username: 'me' }), readCache: () => null, writeCache: () => {} },
}));

import { fetchBookComments, createComment } from '../../services/commentsService';
import useConnectivityStore from '../connectivityStore';
import useCommentsStore from '../commentsStore';

const store = () => useCommentsStore.getState();
const threads = () => store().byBook.bk_1.threads.map((t) => [t.anchorKey, t.comments.map((c) => c.body)]);

const row = (id, body, extra = {}) => ({ id, body, username: 'ann', page: 4, replies: [], ...extra });
const thread = (key, text, comments) => ({ anchor_key: key, page: 4, anchor_text: text, unread_count: 0, comments });

const post = (anchorText, key) => {
  createComment.mockImplementationOnce((roomId, bookId, comment) => Promise.resolve({
    status: 201,
    response: row('c_mine', 'mine', { username: 'me', client_id: comment.clientId, anchor: { key } }),
  }));
  return store().addComment({ roomId: 'rm_1', bookId: 'bk_1', page: 4, anchorText, body: 'mine' });
};

beforeEach(async () => {
  useConnectivityStore.setState({ online: true });
  useCommentsStore.setState({ byBook: {} });
  fetchBookComments.mockResolvedValueOnce({
    status: 200,
    response: { threads: [thread('k_him', 'him.\n”', [row('c_1', 'theirs')]), thread('k_her', 'her', [row('c_2', 'other')])] },
  });
  await store().loadComments('rm_1', 'bk_1');
});

it('joins the thread the other phone started, without a reload', async () => {
  await post('him.”', 'k_him');
  expect(threads()).toEqual([['k_him', ['theirs', 'mine']], ['k_her', ['other']]]);
});

it('a passage of its own stays its own', async () => {
  await post('them', 'k_them');
  expect(threads()).toHaveLength(3);
  expect(threads()).toContainEqual(['k_them', ['mine']]);
});
