// What a placeholder says (report-block R7.4), aloud too (R12.3).
const placeholderText = (comment) => {
  if (comment.hidden) {
    return 'You reported this comment';
  }
  return comment.deleted === 'moderator' ? 'Removed by ReadPanda' : 'Comment deleted';
};

export default placeholderText;
