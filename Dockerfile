FROM node:18-alpine

RUN apk add --no-cache netcat-openbsd iproute2
WORKDIR /app

COPY package*.json ./
RUN npm install
COPY . .

EXPOSE 5001-5010

# default cmd (nanti di overwrite compose)
CMD ["npm", "run", "server", "5001"]
