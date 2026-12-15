let t;
onmessage = (e) => {
  clearInterval(t);
  if (e.data === 1) t = setInterval(() => postMessage(1), 25);
};
