export function emitWithAck(socket, event, payload) {
  return new Promise((resolve, reject) => {
    if (!socket?.connected) {
      reject(new Error("Koneksi realtime belum tersedia."));
      return;
    }

    socket.timeout(8000).emit(event, payload, (error, response) => {
      if (error) {
        reject(new Error("Server realtime tidak merespons."));
        return;
      }
      if (response?.data === null) {
        reject(new Error(response.pesan || "Permintaan realtime gagal."));
        return;
      }
      resolve(response?.data);
    });
  });
}
