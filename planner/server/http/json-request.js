export function checkJsonRequest(req, res, next) {
  res.set("Cache-Control", "no-store");
  if (["POST", "PUT", "PATCH", "DELETE"].includes(req.method)) {
    const origin = req.get("origin");
    if (origin && origin !== `${req.protocol}://${req.get("host")}`) {
      return res.status(403).json({message: "이 페이지에서 요청을 다시 시도해 주세요."});
    }
    if (!req.is("application/json")) {
      return res.status(415).json({message: "지원하지 않는 요청 형식이에요."});
    }
  }
  next();
}
